---
title: 'Arduino 기반 스마트 주차장'
description: 'Arduino와 ESP-01로 구성한 장치 5대를 C++ 서버에 연결해 주차 상태를 확인하고, 차단봉과 안내등을 제어하는 팀 프로젝트.'
order: 1
category: Embedded
type: team
period: '2026.08.13 – 2026.08.28'
team: 5
role: [주차 로직 설계, 다중 Arduino 식별·통합, 서보 제어 안정화, 발표]
stack: [Arduino UNO, ESP-01, C++11, TCP/IP, Android, HTML/CSS/JavaScript]
thumbnail: ../../assets/projects/smart-parking/hardware-front.jpg
thumbnailAlt: '주차 공간 다섯 곳, LCD와 안내 LED, 입출구 차단봉을 갖춘 스마트 주차장 모형의 앞면'
repository: https://github.com/chipmunk-git/arduino-smart-parking
featured: true
status: completed
draft: false
sample: false
---

## 프로젝트 개요

센서로 주차 상태를 확인하고, 입출구 차단봉과 주차 공간 안내등을 제어하는 스마트 주차장 모형을 만들었습니다. Wi-Fi를 이용해 Arduino 보드 5대를 C++ 서버에 연결했습니다. 주차할 자리를 정하고 차단봉과 안내등에 명령을 보내는 일은 서버가 처리하도록 했습니다.

![주차 공간 다섯 곳, LCD와 안내 LED, 입출구 차단봉을 갖춘 스마트 주차장 모형의 앞면](../../assets/projects/smart-parking/hardware-front.jpg)

*팀에서 제작한 모형의 앞면입니다. 주차 공간과 안내 장치의 배치를 볼 수 있습니다. 사진 출처: 팀 발표자료.*

![스마트 주차장 모형 뒤쪽의 Arduino 보드, ESP-01, 릴레이와 장치 배선](../../assets/projects/smart-parking/hardware-back.jpg)

*모형 뒷면의 Arduino 보드와 ESP-01, 릴레이 배선입니다. 사진 출처: 팀 발표자료.*

번호판은 Android 앱으로 촬영하고, 주차 상태와 주차 위치는 웹 화면에 표시했습니다.

> 시스템은 팀이 함께 만들었습니다. 제가 직접 참여한 부분은 바로 아래 ‘나의 참여 범위’에 적었습니다.

## 나의 참여 범위

- **주차 로직 설계:** 입차·주차·출차 과정을 단계별로 나누고, 차량 감지와 주차 상태 확인, 차단봉과 안내 장치의 동작이 이어지는 흐름을 정리했습니다.
- **Arduino 5대 통합:** 따로 시험하던 보드 5대를 하나의 서버에 연결하는 작업에 참여했습니다. 서버가 각 보드를 구분하고 해당 보드에 연결된 센서와 제어 장치를 다룰 수 있도록, 보드마다 다른 장치 식별자(`DEVICE_ID`)를 설정한 펌웨어를 업로드했습니다.
- **서보모터 제어 안정화:** ESP-01 통신 중 차단봉이 목표 각도보다 더 돌아가는 문제를 살펴봤습니다. 서보모터를 움직일 때만 제어 신호를 내보내는 방식을 검토했지만, 그사이 통신이 겹치면 같은 문제가 남았습니다. 팀원들과 논의를 거쳐 최종 펌웨어에 하드웨어 PWM을 적용했습니다.
- **프로젝트 발표:** 팀 프로젝트의 시스템 구조와 주요 기능, 기술적 문제와 대응 과정을 발표했습니다.

## 시스템 구성

![Arduino UNO·ESP-01 장치 다섯 대와 C++ 서버, Android 앱, 웹 화면을 연결한 시스템 구성도](../../assets/projects/smart-parking/overview.svg)

*팀 최종 저장소의 문서를 보고 그린 시스템 구성도입니다.*

보드 5대와 Android 앱, 웹 화면은 모두 서버 프로그램 하나에 연결했습니다.

| 구성 | 역할 |
| --- | --- |
| P1 | 주차 공간 A1\~A3와 입구 센서 |
| P2 | 주차 공간 A4\~A5와 출구 센서 |
| P3 / P4 | 입구 / 출구 차단봉의 서보 제어 |
| P5 | 주차 공간 안내등의 릴레이 제어 |
| C++ 서버 | 장치 연결, 주차 규칙, 화면과 앱의 요청 처리 |
| Android 앱 | 서버 요청에 따른 번호판 촬영 |
| 웹 화면 | 주차 상태 관제, 주차 위치 확인, 별도의 자리 선택 화면 |

## 주요 구현

### Arduino 5대 통합

초기에는 팀원들이 각자의 PC에서 서버를 실행하며 보드를 따로 시험했습니다. 같은 펌웨어를 복사해 썼기 때문에 보드의 식별자가 모두 예시 값인 `P1`이었고, 한 서버에 함께 연결하려면 보드마다 다른 값을 정해야 했습니다.

수정 전 서버는 같은 식별자를 가진 장치가 다시 접속하면 기존 연결을 끊고 새 연결로 교체했습니다. 식별자가 같은 보드 두 대가 한 서버에 붙으면 서로의 연결을 번갈아 끊었고, 드러난 증상은 연결이 불안정하다는 것뿐이라 식별자가 원인이라고 의심하기 어려웠습니다.

제가 참여한 통합 작업에서는 각 보드의 식별자를 `P1`\~`P5`로 설정하고, 수정한 펌웨어를 해당 Arduino에 업로드했습니다. 그래야 서버가 상태를 보낸 보드를 알아보고, 명령도 그 보드에 보낼 수 있었습니다.

최종 서버는 같은 식별자가 다른 IP에서 접속하면 두 번째 연결을 거절하고 로그를 남기며, 예시 값 `P1`을 그대로 쓴 보드가 접속하면 식별자를 바꾸라고 경고하도록 수정되었습니다.

관련 코드: [같은 식별자 판별](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/server/nodes.h#L1188-L1211), [예시 값 경고](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/server/config.h#L297-L299)

최종 모형에서는 전원 하나만으로 보드 5대를 정상적으로 구동하는 데 성공했습니다.

### 입차 흐름

<ol class="flow-diagram">
  <li>입구 감지<small>센서 상태를 서버에 전달</small></li>
  <li>번호판 촬영<small>Android 앱에 요청하고 응답 수신</small></li>
  <li>자리 안내<small>자동 배정한 공간의 안내등 점등, LCD에 번호 표시</small></li>
  <li>차단봉 개방<small>안내를 켠 뒤 입구 차단봉 열기</small></li>
  <li>차량 통과<small>입구 통과 후 차단봉 닫기</small></li>
  <li>주차 확인<small>점유 상태 반영, 안내등 소등과 번호 기록</small></li>
</ol>

운전자가 진입 전에 주차할 위치를 알 수 있도록, 배정된 자리의 안내등을 켜고 그 자리의 LCD에 차량 번호를 표시한 다음 차단봉을 여는 순서로 정했습니다.

### 장치와 서버의 통신

메시지는 한 줄짜리 텍스트 프레임에 담고, 깨진 줄을 그대로 처리하지 않도록 줄마다 체크섬을 붙였습니다.

| 프레임 | 방향 | 의미 |
| --- | --- | --- |
| `S` | 보드 → 서버 | 센서와 장치 상태 |
| `D` | 보드 → 서버 | 모듈 구성 등록 |
| `A` | 보드 → 서버 | 명령에 대한 응답 |
| `G` | 서버 → 보드 | 장치 명령 |

체크섬이 맞지 않는 줄을 버리는 검사와, 응답(`A`)이 오지 않은 명령에 같은 번호(`rid`)를 붙여 다시 보내는 재전송 기능을 넣었습니다. 보드에는 이미 처리한 번호가 다시 오면 실행하지 않고 앞서 보낸 응답만 돌려주는 처리를 추가했습니다.

각 보드의 스케치(`p1.ino`\~`p5.ino`)에 적은 `DEVICE_ID`는 `S` 상태 프레임에 넣어 서버에 보냈습니다. 서버가 이 값을 보고 어느 보드인지 구분하고, 명령을 보낼 때는 장치 ID와 모듈 이름을 함께 확인해 대상 보드를 고르도록 했습니다.

관련 코드: [p1.ino 식별자 설정](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/ardu/p1/p1.ino#L21), [상태 프레임 생성](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/ardu/p1/Modules.h#L321-L328), [장치 식별](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/server/nodes.h#L18), [명령 대상 조회](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/server/downlink.h#L393)

## 기술 선택과 판단

| 문제 | 구현 방식 | 고려한 점 |
| --- | --- | --- |
| UNO ↔ ESP-01의 SoftwareSerial 송수신 제약 | 장치가 송신하는 시간과 서버 명령을 받는 시간을 구분 | 송신과 응답 대기 시점을 함께 관리 |
| 응답을 기다리는 동안 다른 처리가 멈춤 | 보드는 `millis()`, 서버는 `select()` 이벤트 루프 사용 | 긴 대기를 줄이고 다른 이벤트도 처리 |
| 연결이 끊기거나 센서에 오류가 나면 주차 상태를 알 수 없음 | `occupied`와 `value_state`를 함께 확인하고 `unknown` 상태 유지 | 측정하지 못한 자리를 빈자리로 판단하지 않기 |

서버에서는 통신 엔진이 이벤트를 전달하고, `lot.cpp`가 주차 규칙을 처리하도록 역할을 나눴습니다.

## 문제 해결 기록

### 서보모터 제어 안정화

ESP-01과 통신하는 동안 차단봉이 목표 각도보다 더 움직이는 문제가 있었습니다. 파형은 측정하지 못했지만, `SoftwareSerial` 송신이 원인이라고 추정했습니다. Servo 라이브러리는 타이머 인터럽트로 제어 펄스를 끝내는데, `SoftwareSerial`이 송신하는 동안에는 인터럽트가 막혀 펄스가 길어질 수 있습니다. 서보모터의 각도는 펄스 폭에 따라 정해지므로, 펄스가 길어지면 차단봉이 더 돌아갑니다.

중간 검토 과정에서는 서보모터를 움직일 때만 제어 신호를 내보내는 방법을 살펴봤습니다. 서보모터를 연결하고(`servo.attach()`) 각도를 지정한 뒤(`servo.write()`), 이동할 시간을 주고 신호를 멈추는(`servo.detach()`) 방식이었습니다. 신호가 나가는 시간은 줄었지만, 그사이 통신이 겹치면 같은 문제가 남았습니다.

팀원들과 논의를 거쳐 최종 펌웨어에는 Servo 라이브러리 대신 Timer2 하드웨어 PWM 방식이 적용되었습니다. 하드웨어 PWM에서는 CPU 인터럽트 없이 타이머가 직접 펄스를 만들기 때문에, `SoftwareSerial`이 송신하는 동안에도 정한 폭의 펄스가 나갑니다. 움직일 때만 신호를 내보내고 500ms 뒤에 끄는 구조는 최종 코드에도 그대로 남았습니다. 최종 시연에서는 차단봉이 떨림 없이 동작했습니다.

관련 코드: [입구 차단봉 제어](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/ardu/p3/p3.ino#L31-L71)

### ESP-01 연결 끊김

ESP-01의 연결이 반복해서 끊겼기에 절전 설정, 시리얼 수신 버퍼, 송수신 타이밍, 블로킹 대기 구간을 점검했습니다.

AT 초기화 과정에서 절전 기능을 끄고, 루프에는 수신 데이터를 계속 처리하는 코드를 넣었습니다. 장치가 송신하는 시간과 서버 명령을 받는 시간도 나누었습니다.

### 명령을 보내지 못했는데 성공했다고 표시된 로그

등록되지 않은 모듈에 명령을 보내지 못했는데도, 로그에는 안내등을 켰다고 표시되는 문제가 있었습니다.

명령을 보내는 함수의 반환값을 확인해, 보내지 못했을 때는 안내등을 켜지 못했다는 로그를 남기도록 고쳤습니다.

## 결과와 확인 자료

최종 시연에서 입차·자리 안내·주차·출차의 전체 흐름이 동작하는 것을 확인했습니다.

최종 저장소에서 보드별 펌웨어(`ardu/`)와 C++ 서버(`server/`), Android 앱(`android/`), 웹 화면(`web/`), 시스템 설명서(`doc/`)를 확인할 수 있습니다.

### 코드와 시스템 설명

- [팀 최종 저장소와 README](https://github.com/chipmunk-git/arduino-smart-parking)
- [네트워크와 패킷 흐름](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/doc/1-%EB%84%A4%ED%8A%B8%EC%9B%8C%ED%81%AC%EC%99%80-%ED%8C%A8%ED%82%B7-%ED%9D%90%EB%A6%84.md)
- [동작 구조와 시퀀스](https://github.com/chipmunk-git/arduino-smart-parking/blob/main/%EA%B3%BC%EC%A0%9C/1/release/doc/2-%EB%8F%99%EC%9E%91%EA%B5%AC%EC%A1%B0%EC%99%80-%EC%8B%9C%ED%80%80%EC%8A%A4.md)
