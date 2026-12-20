---
title: '하드웨어 PWM과 소프트웨어 PWM의 차이 — Arduino UNO 기준'
description: 'Arduino UNO R3에서 하드웨어 PWM(analogWrite)과 소프트웨어 PWM(Servo 라이브러리)이 파형을 만드는 원리와 인터럽트 영향을 비교한 글.'
order: 3
category: Arduino
tags: [Arduino, PWM, Servo]
draft: false
sample: false
---

Arduino UNO R3(ATmega328P)의 PWM 출력은 칩 안의 타이머 회로가 핀 전압을 직접 바꾸는 하드웨어 PWM(`analogWrite()`)과, CPU가 명령을 실행해 핀 전압을 바꾸는 소프트웨어 PWM(`Servo` 라이브러리 등)으로 나뉩니다. 두 방식 모두 핀 전압을 `HIGH`와 `LOW`로 번갈아 바꾸지만, 파형을 내보내는 동안 CPU가 하는 일이 다릅니다.

## PWM 신호의 모양

디지털 핀은 `HIGH`(약 5V)와 `LOW`(약 0V) 두 전압만 출력합니다. PWM(Pulse Width Modulation, 펄스 폭 변조)은 이 두 전압을 번갈아 내보내면서, `HIGH` 전압이 유지되는 시간을 조절하는 방식입니다. 이때 반복되는 시간 간격을 주기(Period), 한 주기에서 `HIGH` 전압이 차지하는 비율을 듀티비(Duty Cycle)라고 합니다.

LED는 한 주기에서 켜져 있는 시간의 비율이 높을수록 밝아 보이며, `analogWrite(핀, 값)`는 이 비율을 `0`\~`255`의 256단계로 정합니다. 일반적인 서보모터는 한 주기에서 `HIGH` 전압이 유지되는 시간(펄스 폭)에 따라 목표 각도가 정해집니다. 기본 설정의 `Servo` 라이브러리는 폭이 `544`\~`2400µs`인 펄스를 최소 20ms 간격으로 보냅니다.

## 하드웨어 PWM의 동작

UNO R3에는 타이머 회로가 3개(`Timer0`, `Timer1`, `Timer2`) 있고, 타이머마다 보드에 물결 표시가 있는 핀이 두 개씩 연결되어 있습니다. `5, 6번`은 `Timer0`, `9, 10번`은 `Timer1`, `3, 11번`은 `Timer2`에 속합니다.

타이머 회로 안에는 숫자를 세는 카운터와, 기준값을 저장하는 비교 레지스터가 있습니다. `analogWrite(5, 64)`를 호출하면 CPU는 타이머 출력을 `5번` 핀에 연결하고, 비교 레지스터에 `64`를 적습니다. CPU가 할 일은 여기서 끝나고, 바로 다음 코드로 넘어갑니다.

그 뒤로는 타이머 회로가 `5번` 핀의 전압을 직접 바꿉니다. 주기가 시작될 때 전압을 `HIGH`로 올리고, 카운터가 `64`와 같아질 때 `LOW`로 내립니다. 다만 `0`이나 `255`를 넣으면, `analogWrite()`는 PWM 파형을 만들지 않고 `digitalWrite()`를 호출해 핀 전압을 각각 `LOW`와 `HIGH`에 고정합니다.

세 타이머는 모두 16MHz 클록 신호 64번마다 1씩 세지만, 한 주기를 세는 방식이 달라 주파수가 다릅니다. `Timer0`(`5, 6번`)는 `0`부터 `255`까지 256번 세고 `0`으로 돌아가므로, 계산상 약 977Hz(`16MHz / 64 / 256`)가 나옵니다. `Timer1`(`9, 10번`)과 `Timer2`(`3, 11번`)는 `255`까지 올라갔다가 `0`까지 내려오며 510번 세므로, 계산상 약 490Hz(`16MHz / 64 / 510`)가 나옵니다.

## 소프트웨어 PWM의 동작

`Servo` 라이브러리는 `Timer1`으로 핀 전압을 바꿀 시점을 정합니다. 서보모터 핀을 지정하는 `attach()`는 처음 호출될 때 `Timer1`의 PWM 기능을 끄고, 카운터가 비교 레지스터 값과 같아질 때마다 인터럽트가 발생하게 설정합니다. 인터럽트가 발생하면 CPU는 실행하던 코드를 잠시 멈추고, 인터럽트 처리 함수에서 `digitalWrite()`를 호출해 핀 전압을 바꿉니다.

서보모터 하나를 연결했을 때, 인터럽트 처리 함수는 다음 순서로 펄스를 만듭니다.

1. 현재 카운터 값에 펄스 폭만큼 더한 값을 비교 레지스터에 적고, 핀 전압을 `HIGH`로 올립니다.
2. 카운터가 그 값에 닿아 인터럽트가 다시 발생하면, 핀 전압을 `LOW`로 내립니다.
3. 최소 20ms 간격을 맞춰 1번부터 반복합니다.

이렇게 CPU가 핀 전압을 바꾸므로, 하드웨어 PWM 핀이 아닌 일반 디지털 핀에도 서보모터를 연결할 수 있습니다. 대신 `Servo` 라이브러리가 `Timer1` 설정을 덮어쓰기 때문에, 서보모터를 다른 핀에 연결해도 `Timer1`을 쓰는 `9, 10번` 핀에서는 `analogWrite()`의 PWM을 쓸 수 없습니다.

핀 전압을 `LOW`로 내리려면 인터럽트 처리 함수가 실행되어야 하는데, 다른 코드가 인터럽트를 막고 있으면 바로 실행되지 못합니다. 예를 들어 `SoftwareSerial`은 `9600bps`에서 1바이트를 보낼 때마다 약 0.94ms 동안 인터럽트를 막습니다([하드웨어 시리얼과 소프트웨어 시리얼의 차이](/blog/arduino-hardware-software-serial/)). 펄스를 끝낼 시점이 이 구간과 겹치면, 인터럽트가 다시 허용된 뒤에야 핀 전압이 `LOW`로 바뀌어 밀린 시간만큼 펄스가 길어집니다.

![인터럽트가 막혔을 때 두 방식의 펄스 비교. 하드웨어 PWM은 정한 시점에 핀 전압이 LOW로 내려가고, 소프트웨어 PWM은 인터럽트가 다시 허용된 뒤에야 핀 전압이 LOW로 내려가 펄스가 길어집니다.](../../assets/blog/servo-pulse-interrupt-delay.svg)

## 두 방식의 차이

| 구분 | 하드웨어 PWM (`analogWrite()`) | 소프트웨어 PWM (`Servo` 라이브러리) |
| --- | --- | --- |
| 핀 전압을 바꾸는 주체 | 타이머 출력 비교 회로 | 타이머 인터럽트 안의 `digitalWrite()` |
| UNO R3 사용 핀 | `3, 5, 6, 9, 10, 11번` 6개 고정 | 디지털 핀 가운데 골라서 지정 (대신 `9, 10번`의 PWM은 사용 불가) |
| CPU를 쓰는 때 | 출력을 설정하거나 듀티비를 바꿀 때 | 매 주기 핀을 켜고 끄는 인터럽트마다 |
| 인터럽트가 밀릴 때 영향 | 없음 (타이머 회로가 파형 유지) | 핀 전압을 `LOW`로 내리는 시점이 늦어지면 펄스가 길어짐 |

## UNO R3에서 고르는 기준

LED 밝기를 조절할 때는 `analogWrite()`로 충분합니다. 하지만 서보모터는 보통 약 20ms마다 펄스를 하나씩 받습니다. `analogWrite()`의 기본 주기는 길어야 약 2ms라서, 서보모터에는 `Servo` 라이브러리를 씁니다.

아래 예제는 `analogWrite()`와 `Servo` 라이브러리를 함께 쓰는 코드입니다. `Servo` 라이브러리가 `Timer1`을 쓰므로, LED는 `9, 10번`이 아닌 `5번` 핀에 연결합니다. 서보모터는 일반 디지털 핀인 `4번` 핀에 연결합니다.

```cpp
#include <Servo.h>

const int LED_PIN = 5;   // Timer0 하드웨어 PWM 핀 (9·10번은 피함)
const int SERVO_PIN = 4; // 일반 디지털 핀 (Timer1 인터럽트가 제어)

Servo myServo;

void setup() {
  myServo.attach(SERVO_PIN);
  analogWrite(LED_PIN, 64); // 약 25% 듀티비 출력
  myServo.write(90);        // 서보모터 목표 각도 90도 지정
}

void loop() {
  // 파형이 나가는 동안 다른 작업을 실행할 수 있음
}
```

다만 `SoftwareSerial`처럼 인터럽트를 막는 라이브러리를 함께 쓰면 서보모터의 펄스가 길어질 수 있습니다. 이 문제를 피하고 싶다면, 타이머 설정을 직접 바꿔 주기를 20ms에 가깝게 맞추고 하드웨어 PWM으로 서보모터를 제어할 수도 있습니다.

## 참고 자료

- [ATmega328P 데이터시트 (Section 14·15·17 Timer/Counter0·1·2) — Microchip / Atmel](https://ww1.microchip.com/downloads/en/DeviceDoc/Atmel-7810-Automotive-Microcontrollers-ATmega328P_Datasheet.pdf)
- [wiring.c — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/cores/arduino/wiring.c)
- [wiring_analog.c — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/cores/arduino/wiring_analog.c)
- [pins_arduino.h (standard) — ArduinoCore-avr](https://github.com/arduino/ArduinoCore-avr/blob/master/variants/standard/pins_arduino.h)
- [analogWrite() — Arduino Language Reference](https://docs.arduino.cc/language-reference/en/functions/analog-io/analogWrite/)
- [Servo.h — arduino-libraries/Servo](https://github.com/arduino-libraries/Servo/blob/master/src/Servo.h)
- [ServoTimers.h (avr) — arduino-libraries/Servo](https://github.com/arduino-libraries/Servo/blob/master/src/avr/ServoTimers.h)
- [Servo.cpp (avr) — arduino-libraries/Servo](https://github.com/arduino-libraries/Servo/blob/master/src/avr/Servo.cpp)
- [Servo Library — Arduino Documentation](https://docs.arduino.cc/libraries/servo/)
