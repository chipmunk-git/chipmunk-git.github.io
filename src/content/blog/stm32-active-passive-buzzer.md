---
title: '능동형 부저와 수동형 부저의 차이 — STM32 PWM 계산과 GPIO 제어'
description: '능동형 부저와 수동형 부저의 동작 차이를 비교하고, STM32에서 GPIO 출력과 HAL_GetTick()으로 반복 경고음을 내는 방법을 정리한 글.'
order: 1
category: STM32
tags: [STM32, GPIO, PWM]
draft: false
sample: false
---

검은 원통형 부저는 겉보기에는 거의 같아도, 일반 GPIO 출력만으로 소리가 나는 능동형 부저(Active Buzzer)와 주기적인 파형을 넣어 줘야 하는 수동형 부저(Passive Buzzer)로 나뉩니다. 부품에 따라 STM32 핀 설정과 제어 코드가 달라집니다.

## 내부 발진 회로 유무

두 부저를 가르는 기준은 소리를 내는 주기 신호를 부품 안에서 스스로 만드는지 여부입니다. 실습용 키트 부품은 밑면을 뒤집어 봤을 때 검은 수지로 평평하게 막혀 있으면 능동형, 초록색 기판(PCB)이 보이면 수동형인 경우가 많습니다.

| 구분 | 능동형 (Active) | 수동형 (Passive) |
| --- | --- | --- |
| 내부 발진 회로 | 있음 | 없음 |
| MCU가 공급할 신호 | 직류 전원 인가·차단 (GPIO) | 주기적인 구형파 (주로 타이머 PWM) |
| 음높이 변경 | 고정된 음 위주 | 구동 주파수 변경으로 조절 가능 |
| 적합한 용도 | 단순 경고음·알림음 | 높낮이가 다른 효과음·멜로디 |

능동형 부저는 발진 회로가 들어 있어 정격 직류 전원만 연결하면 자체적으로 진동 신호를 만듭니다. MCU는 전원을 켜고 끄는 일만 하면 됩니다. 수동형 부저는 내부 발진 회로가 없어 직류 전압만으로는 소리가 나지 않고, 외부에서 HIGH와 LOW가 일정 주기로 반복되는 신호를 넣어 줘야 합니다.

## 수동형 부저의 타이머 PWM 계산

수동형 부저는 주로 타이머 PWM으로 구동합니다. 주파수 1kHz, 듀티비(Duty Cycle) 50%인 신호라면 한 주기 1ms 동안 HIGH 0.5ms와 LOW 0.5ms가 번갈아 나옵니다. 수동형 자기식 부저는 이 구동 주파수에 따라 음높이가 바뀝니다.

```text
1kHz PWM / Duty Cycle 50%

HIGH ┌────┐    ┌────┐    ┌────
     │    │    │    │    │
LOW  ┘    └────┘    └────┘
     0.5ms 0.5ms
     └── 1ms ──┘
```

STM32 타이머에서 이 파형은 분주비(`PSC`), 카운터 주기(`ARR`), 비교값(`CCR`)으로 맞춥니다. 일반 업카운트 모드에서 PWM 주파수는 다음 식으로 계산합니다.

```text
f_PWM = f_TIM / ((PSC + 1) × (ARR + 1))
```

타이머 입력 클록(`f_TIM`)이 64MHz인 환경에서 `PSC = 63`, `ARR = 999`를 넣으면 `64,000,000 / ((63 + 1) × (999 + 1)) = 1,000Hz`, 즉 1kHz가 됩니다. 카운터가 0부터 세기 때문에 분주비와 주기에 각각 1을 더합니다. 듀티비는 `CCR`로 정하며, `ARR = 999`일 때 `CCR = 500`이면 50%입니다.

## 능동형 부저 GPIO 출력 제어

능동형 부저로 단순 경고음만 낼 때는 타이머가 필요 없습니다. `PA6` 같은 일반 GPIO 출력 핀을 설정해 `HAL_GPIO_WritePin()`으로 HIGH와 LOW만 전환하면 됩니다.

```c
#include <stdbool.h>
#include <stdint.h>

static bool pin_high = false;

static void set_buzzer_pin(bool on)
{
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_6, on ? GPIO_PIN_SET : GPIO_PIN_RESET);
    pin_high = on;
}
```

초기화할 때는 출력 모드로 바뀌는 순간 부저가 의도치 않게 울리지 않도록, GPIOA 클록을 켠 뒤 `HAL_GPIO_Init()` 전에 핀 출력부터 `GPIO_PIN_RESET`(LOW)으로 맞춥니다.

```c
__HAL_RCC_GPIOA_CLK_ENABLE();

HAL_GPIO_WritePin(GPIOA, GPIO_PIN_6, GPIO_PIN_RESET);

GPIO_InitTypeDef gpio = {0};
gpio.Pin = GPIO_PIN_6;
gpio.Mode = GPIO_MODE_OUTPUT_PP;
gpio.Pull = GPIO_NOPULL;
gpio.Speed = GPIO_SPEED_FREQ_LOW;

HAL_GPIO_Init(GPIOA, &gpio);
```

## `HAL_GetTick()`으로 경고음 간격 제어

경고음을 끊어 울리게 하려면 켜짐과 꺼짐 시간을 상수로 정합니다. 아래 예시는 200ms 켜짐과 500ms 꺼짐을 반복하는 기준입니다.

```c
#define BEEP_ON_MS  200u
#define BEEP_OFF_MS 500u
```

이 간격을 `HAL_Delay(500)`으로 만들면 0.5초 동안 메인 루프가 멈춰 통신 수신이나 버튼 입력 처리가 밀립니다. 대신 `HAL_Init()` 이후 기본 설정에서 1ms마다 1씩 늘어나는 `HAL_GetTick()`으로 마지막 전환 뒤 몇 ms가 지났는지만 확인하고 다음 처리로 넘깁니다. 경보를 끌 때는 `alarm_active`와 함께 핀 출력도 LOW로 내려 부저가 켜진 채 남지 않게 합니다.

```c
static bool alarm_active = false;
static uint32_t last_toggle_ms = 0;

static void set_alarm(bool on)
{
    if (!on) {
        alarm_active = false;
        set_buzzer_pin(false);
        return;
    }
    if (alarm_active) return;

    alarm_active = true;
    last_toggle_ms = HAL_GetTick();
    set_buzzer_pin(true);
}

static void poll_buzzer_pattern(void)
{
    if (!alarm_active) return;

    const uint32_t now = HAL_GetTick();
    const uint32_t elapsed = now - last_toggle_ms;

    if (pin_high && elapsed >= BEEP_ON_MS) {
        set_buzzer_pin(false);
        last_toggle_ms = now;
    } else if (!pin_high && elapsed >= BEEP_OFF_MS) {
        set_buzzer_pin(true);
        last_toggle_ms = now;
    }
}
```

메인 루프에서 `poll_buzzer_pattern()`을 계속 호출하면 부저가 울리고 쉬는 동안에도 다른 입력 처리를 이어 갈 수 있습니다. 메인 루프 안의 다른 작업이 길어지면 실제 출력 전환 시점도 그만큼 밀립니다.

## 참고 자료

- [STM32F103RB 데이터시트 — STMicroelectronics](https://www.st.com/resource/en/datasheet/stm32f103rb.pdf)
