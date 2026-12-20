---
title: '원본 모델과 양자화 모델의 차이 — whisper.cpp 기준'
description: 'whisper.cpp의 원본(F16)과 q8_0, q5_1 양자화 모델이 가중치를 저장하는 방식과 CPU 계산 과정, 처리 시간의 차이를 정리한 글.'
order: 5
category: AI
tags: [Whisper, whisper.cpp, Quantization]
draft: false
sample: false
---

음성 인식 모델 Whisper를 `whisper.cpp`로 사용하기 위해서는, 모델 파일을 별도로 다운로드해야 합니다. 모델은 `tiny`, `base`, `small`처럼 크기가 여러 가지인데, 같은 `base` 모델도 `ggml-base.bin`, `ggml-base-q8_0.bin`, `ggml-base-q5_1.bin` 등으로 나뉘어 있습니다. 이 가운데 `q8_0`나 `q5_1`이 붙은 파일은 원본인 `ggml-base.bin`보다 용량이 작습니다.

## 모델 파일의 크기

Hugging Face의 `ggerganov/whisper.cpp` 저장소에서 확인한 파일 크기입니다(`1MB = 100만 바이트`).

| 모델 | 원본 (`F16`) | `q8_0` (원본 대비) | `q5_1` (원본 대비) |
| --- | --- | --- | --- |
| `tiny` | 77.7MB | 43.5MB (56.0%) | 32.2MB (41.4%) |
| `base` | 148.0MB | 81.8MB (55.3%) | 59.7MB (40.4%) |
| `small` | 487.6MB | 264.5MB (54.2%) | 190.1MB (39.0%) |

모델 파일의 대부분은 학습으로 얻은 숫자인 가중치(Weight)가 차지합니다. `q8_0`는 이 숫자를 8비트, `q5_1`은 5비트 정수로 바꿔 저장해서 파일이 작습니다. 이렇게 용량을 줄이는 방법을 양자화(Quantization)라고 합니다.

## 가중치를 저장하는 방식

모델 원본은 가중치 대부분을 16비트 부동소수점(Floating Point) 형식인 `F16`으로 저장합니다. 양자화할 때는 이 소수를 더 짧은 정수로 바꾸고, 원래 값으로 되돌릴 때 곱할 배율(Scale)을 함께 저장합니다.

배율 하나를 모델 전체가 함께 쓰면, 유난히 큰 값에 배율을 맞추느라 작은 값들은 서로 달라도 같은 정수가 되기 쉽습니다. 그래서 가중치를 32개씩 묶은 블록(Block)마다 배율을 따로 둡니다.

8비트 정수는 1바이트에 하나씩 넣으면 됩니다. 5비트 정수는 1바이트에 맞지 않아서, 아래 4비트는 두 개씩 묶고 남은 1비트는 따로 모읍니다. 또한 `q5_1`은 블록에서 가장 작은 값을 정수 `0`으로 삼기 때문에, 이 최솟값도 저장합니다.

![가중치 32개를 저장하는 크기 비교. F16은 64바이트입니다. q8_0는 배율 2바이트와 정수 32바이트를 합쳐 34바이트이고, q5_1은 배율 2바이트, 최솟값 2바이트, 맨 위 1비트 4바이트, 아래 4비트 16바이트를 합쳐 24바이트입니다.](../../assets/blog/quantized-block-size.svg)

배율과 최솟값까지 더하면 가중치 하나에 `q8_0`는 평균 8.5비트, `q5_1`은 6비트가 필요합니다. 원본 16비트의 53.1%와 37.5%입니다. 앞의 표에서는 비율이 이보다 높은데, 일부 값을 양자화하지 않고 원래 형식으로 남기기 때문입니다.

## CPU 계산 과정의 차이

음성을 인식하는 동안에는 가중치에 입력값을 곱해 더하는 계산이 되풀이됩니다. 원본 모델은 소수끼리 곱하지만, 양자화한 모델은 입력값도 8비트 정수로 바꿔 정수끼리 곱합니다. 이렇게 곱해 더한 값에 배율을 곱하면 원래 크기로 돌아옵니다.

8비트 정수는 꺼내서 바로 곱하면 됩니다. 5비트 정수는 나눠 담은 4비트와 1비트를 합쳐야 곱할 수 있고, 최솟값도 계산에 넣어야 합니다.

## 처리 시간과 인식 결과

`whisper.cpp`에 예제로 들어 있는 11초짜리 영어 음성(`jfk.wav`)을 `base` 모델의 원본, `q8_0`, `q5_1`으로 각각 인식해 보았습니다. Apple M5에서 CPU 스레드 4개로 10번씩 실행했고, 표의 시간은 모델 파일을 읽는 시간까지 넣은 중앙값입니다. 앞 절에서 설명한 방식대로 계산하도록 GPU는 사용하지 않았습니다.

| 모델 | 처리 시간 | 원본 대비 시간 |
| --- | --- | --- |
| 원본 (`F16`) | 0.51초 | 기준 |
| `q8_0` | 0.39초 | 23% 짧음 |
| `q5_1` | 0.63초 | 23% 긺 |

측정에는 `whisper.cpp` 1.9.5 개발판(커밋 `4da27c4`)을 사용했고, 빌드 옵션 `GGML_METAL`, `GGML_BLAS`, `GGML_CPU_REPACK`은 `OFF`로 설정했습니다.

크기가 원본의 절반쯤인 `q8_0`가 가장 빨랐고, 그보다 더 작은 `q5_1`은 가장 오래 걸렸습니다. CPU나 `whisper.cpp` 버전이 다르면 이 순서도 달라질 수 있습니다.

인식한 문장은 세 모델이 모두 같았습니다.

> And so my fellow Americans, ask not what your country can do for you, ask what you can do for your country.

## 참고 자료

- [models/README.md — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/models/README.md)
- [models/convert-pt-to-ggml.py — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/models/convert-pt-to-ggml.py)
- [ggml/src/ggml-common.h — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/ggml/src/ggml-common.h)
- [ggml/src/ggml-quants.c — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/ggml/src/ggml-quants.c)
- [examples/quantize/quantize.cpp — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/examples/quantize/quantize.cpp)
- [examples/common-ggml.cpp — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/examples/common-ggml.cpp)
- [ggml/src/ggml-cpu/ggml-cpu.c — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/ggml/src/ggml-cpu/ggml-cpu.c)
- [ggml/src/ggml-cpu/quants.c — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/master/ggml/src/ggml-cpu/quants.c)
- [ggml/src/ggml-cpu/vec.cpp (커밋 4da27c4) — ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/4da27c41cebadb3cbbcd2563e9c7cbc8d84bdcad/ggml/src/ggml-cpu/vec.cpp)
- [ggerganov/whisper.cpp — Hugging Face](https://huggingface.co/ggerganov/whisper.cpp/tree/main)
