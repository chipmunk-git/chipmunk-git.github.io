---
title: '하드웨어 시리얼과 소프트웨어 시리얼의 차이 — Arduino UNO 기준'
description: 'Arduino UNO R3에서 하드웨어 시리얼(Serial)과 소프트웨어 시리얼(SoftwareSerial)이 비트를 주고받는 원리와 인터럽트 차이를 정리한 글.'
order: 2
category: Arduino
tags: [Arduino, UART, SoftwareSerial]
draft: false
sample: false
---

Arduino UNO R3(ATmega328P)의 시리얼 통신은 칩 안의 전용 통신 회로(USART)를 쓰는 하드웨어 시리얼(`Serial`)과, CPU가 핀 전압을 직접 바꾸고 읽는 소프트웨어 시리얼(`SoftwareSerial`)로 나뉩니다. 주고받는 신호의 형식은 같지만, 통신하는 동안 CPU가 하는 일이 다릅니다.

## 시리얼 1바이트의 신호 모양

비동기 시리얼 통신(UART)은 보내는 선과 받는 선을 따로 두고, 각 선에 비트를 한 개씩 차례대로 보냅니다. 비트를 언제 읽을지 알려 주는 클록 선(Clock Line)이 없으므로, 양쪽이 통신 속도(Baud Rate)를 미리 똑같이 맞춰야 합니다. `Serial.begin()`의 기본 설정인 `8N1`(데이터 8비트, 오류 확인용 패리티 비트 없음, 정지 비트 1비트)에서는 1바이트 앞뒤에 시작 비트와 정지 비트가 붙어 총 10비트가 전송됩니다.

![시리얼 1바이트의 신호 모양. 신호선은 HIGH로 대기하다가 시작 비트(St)에서 LOW로 내려가고, D0부터 D7까지 데이터 8비트가 이어진 뒤 정지 비트(Sp)에서 HIGH가 됩니다.](../../assets/blog/uart-8n1-frame.svg)

보낼 데이터가 없을 때 신호선 전압은 `HIGH`로 유지됩니다. 전송을 시작하면 전압이 `LOW`로 내려가 비트 하나를 보내는 시간만큼 유지되며, 이것이 시작 비트(`St`)입니다. 이어서 데이터 8비트를 낮은 자리(`D0`)부터 하나씩 보냅니다. 마지막에 비트 하나를 보내는 시간만큼 `HIGH`로 유지되는 구간이 정지 비트(`Sp`)입니다.

`9600bps`(초당 9,600비트)에서 비트 하나를 보내는 데는 약 0.104ms, 시작·정지 비트를 더한 10비트를 보내는 데는 약 1.04ms가 걸립니다.

## 하드웨어 시리얼의 동작

UNO R3에 하나 있는 통신 회로 `USART0`는 보드의 16MHz 클록을 나눠 통신 속도에 맞는 박자를 만들고, 그 박자에 맞춰 1바이트를 한 비트씩 내보냅니다. 데이터를 보낼 때 CPU는 송신 레지스터나 메모리에 있는 송신 버퍼에 바이트를 넣기만 하면 됩니다. 버퍼가 가득 찼을 때만 빈자리가 날 때까지 기다립니다. 이후 `USART0`가 시작·데이터·정지 비트를 `TX` 핀에 내보내는 동안 CPU는 `loop()`의 다른 코드를 실행합니다. 버퍼에 바이트가 남아 있으면, 송신 레지스터가 빌 때마다 인터럽트가 실행 중인 코드를 잠시 멈추고 다음 바이트를 옮깁니다.

데이터를 받을 때는 `USART0` 수신 회로가 `RX` 핀의 시작 비트를 감지하고, 각 비트의 가운데를 세 번 읽어 두 번 이상 나온 쪽을 그 비트의 값으로 정합니다. 정지 비트까지 받아 8비트가 수신 레지스터에 들어오면, 수신 완료 인터럽트가 실행되어 바이트를 메모리의 수신 버퍼에 옮깁니다.

## 소프트웨어 시리얼의 동작

`SoftwareSerial`은 전용 회로 대신 CPU가 비트 간격을 직접 세며 신호를 주고받는 라이브러리입니다.

보낼 때는 `write()` 안에서 1바이트 전송이 끝날 때까지 기다립니다. 도중에 다른 인터럽트가 끼어들면 비트 폭이 늘어나 신호가 깨질 수 있으므로, 시작 비트 직전에 인터럽트를 모두 막고, 데이터 8비트를 보낸 뒤 핀을 정지 비트(`HIGH`)로 바꾸고 나서 다시 허용합니다. `9600bps`에서는 1바이트마다 9비트를 보내는 시간인 약 0.94ms 동안 다른 인터럽트 처리가 밀립니다.

받을 때는 `RX` 핀이 시작 비트(`LOW`)로 바뀌면 핀 변화 인터럽트가 실행됩니다. 인터럽트 처리 함수는 첫 데이터 비트의 가운데까지 기다린 뒤, 한 비트 간격으로 8비트를 모두 읽어 수신 버퍼에 넣고 정지 비트 구간에서 끝납니다. UNO R3는 기본적으로 이 함수가 끝날 때까지 다른 인터럽트를 막으므로, 이때도 1바이트마다 약 9비트를 받는 동안 다른 인터럽트 처리가 밀립니다.

## 두 방식의 차이

| 구분 | 하드웨어 시리얼 (`Serial`) | 소프트웨어 시리얼 (`SoftwareSerial`) |
| --- | --- | --- |
| UNO R3 사용 핀 | `0번(RX)`, `1번(TX)` 한 쌍 고정 | 디지털 핀 가운데 골라서 지정 |
| 송·수신 버퍼 크기 | 송신 64바이트, 수신 64바이트 | 송신 버퍼 없음, 수신 64바이트 |
| 동시 송수신 | 가능 (보내는 회로와 받는 회로가 따로 있음) | 불가능 (포트를 여러 개 만들어도 한 번에 한 곳만 수신) |
| CPU를 쓰는 때 | 버퍼에 바이트를 넣고 꺼낼 때 | 비트를 보내거나 받는 동안 계속 |
| 다른 인터럽트가 밀리는 시간 | 바이트를 옮기는 짧은 동안 | 1바이트마다 약 9비트를 보내거나 받는 동안 |

## UNO R3에서 고르는 기준

UNO R3의 `0번(RX)`, `1번(TX)` 핀은 PC와의 통신과 스케치 업로드에도 쓰이므로, 다른 장치를 연결한 채 업로드하면 실패할 수 있습니다. 업로드할 때 선을 분리할 수 있고 동작 중에 PC와 통신하지 않는다면, 외부 시리얼 장치 하나는 `Serial`에 연결하는 편이 CPU 대기와 인터럽트 지연을 줄이는 데 유리합니다.

PC 시리얼 모니터에 상태를 출력하면서 외부 시리얼 장치를 하나 더 연결할 때는 다른 디지털 핀에 `SoftwareSerial`을 배정합니다. 아래 예제는 시작할 때 외부 장치에 `HELLO` 한 줄을 보내고, 이후 `SoftwareSerial`에서 읽은 바이트를 PC 시리얼 모니터에 전달합니다.

```cpp
#include <SoftwareSerial.h>

SoftwareSerial extSerial(2, 3); // RX = 2번 핀, TX = 3번 핀

void setup() {
  Serial.begin(9600);    // PC 시리얼 모니터용 하드웨어 시리얼
  extSerial.begin(9600); // 외부 장치용 소프트웨어 시리얼
  extSerial.println("HELLO");
}

void loop() {
  if (extSerial.available() > 0) {
    char c = (char)extSerial.read();
    Serial.write(c);
  }
}
```

## 참고 자료

- [ATmega328P 데이터시트 (Section 19. USART0) — Microchip / Atmel](https://ww1.microchip.com/downloads/en/DeviceDoc/Atmel-7810-Automotive-Microcontrollers-ATmega328P_Datasheet.pdf)
- [HardwareSerial.h — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/cores/arduino/HardwareSerial.h)
- [HardwareSerial.cpp — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/cores/arduino/HardwareSerial.cpp)
- [HardwareSerial_private.h — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/cores/arduino/HardwareSerial_private.h)
- [SoftwareSerial.h — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/libraries/SoftwareSerial/src/SoftwareSerial.h)
- [SoftwareSerial.cpp — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/libraries/SoftwareSerial/src/SoftwareSerial.cpp)
- [Serial — Arduino Language Reference](https://docs.arduino.cc/language-reference/en/functions/communication/serial/)
- [SoftwareSerial Library — Arduino Documentation](https://docs.arduino.cc/learn/built-in-libraries/software-serial/)
