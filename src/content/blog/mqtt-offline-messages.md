---
title: '연결이 끊긴 동안의 MQTT 메시지 처리 — Mosquitto 기준'
description: '세션 유지와 QoS 설정, 보관 메시지의 차이와 중복 전달 원리를 정리한 글.'
order: 6
category: MQTT
tags: [MQTT, Mosquitto, QoS]
draft: false
sample: false
---

MQTT(Message Queuing Telemetry Transport)는 가운데 서버인 브로커(Broker)를 거쳐 장치끼리 메시지를 주고받는 통신 방식입니다. 두 장치는 각각 브로커와 연결되므로, 받는 장치가 끊겨 있어도 메시지를 보낼 수 있습니다.

## 브로커와 토픽

보내는 쪽은 브로커에 메시지를 발행(Publish)하고, 받는 쪽은 받고 싶은 주제를 구독(Subscribe)합니다. 이 주제를 토픽(Topic)이라고 하며, `sensor/temp`와 같은 형식으로 이름이 붙여집니다. 보내는 쪽은 누가 구독하는지 몰라도 되며, 받는 쪽이 끊겼을 때 메시지를 버리거나 저장하는 일도 브로커가 합니다.

## 기본 설정에서 끊겼을 때

Mosquitto는 MQTT 브로커이며, 메시지를 발행하는 `mosquitto_pub`과 구독하는 `mosquitto_sub` 명령을 함께 제공합니다.

아래 시험은 Docker 환경에서 진행했습니다.

```bash
docker run -d --name mosquitto eclipse-mosquitto:2
```

연결이 끊긴 사이에 메시지를 보내고, 다시 연결했을 때 그 메시지가 오는지 확인했습니다. 구독 명령에 `-W 3`을 붙이면 3초 뒤 연결이 끊기고 `Timed out`이 나옵니다.

```bash
docker exec mosquitto mosquitto_sub -t sensor/temp -W 3
docker exec mosquitto mosquitto_pub -t sensor/temp -m "msg-1"
docker exec mosquitto mosquitto_sub -t sensor/temp -W 3
```

다시 연결해도 `msg-1`은 오지 않았습니다. 기본 설정에서는 연결이 끊기면 브로커가 구독 정보도 함께 지우기 때문입니다.

## 밀린 메시지를 받기 위한 조건

같은 순서로 실행하되, 구독할 때 `-i`, `-c`, `-q`를 붙이고 발행할 때도 `-q`를 붙였습니다.

```bash
docker exec mosquitto mosquitto_sub -i sub1 -c -q 1 -t sensor/temp -W 3
docker exec mosquitto mosquitto_pub -q 1 -t sensor/temp -m "msg-1"
docker exec mosquitto mosquitto_pub -q 1 -t sensor/temp -m "msg-2"
docker exec mosquitto mosquitto_sub -i sub1 -c -q 1 -t sensor/temp -W 3
```

이번에는 `msg-1`과 `msg-2`가 모두 도착했습니다.

끊긴 동안 온 메시지를 이어서 받으려면 세 가지 조건이 모두 필요합니다.

- **같은 클라이언트 ID(`-i`):** 브로커는 이 ID를 보고 같은 장치가 다시 연결했다는 것을 압니다. `-i` 없이 `-c`만 붙이면 오류가 납니다.
- **세션 유지(`-c`):** 연결이 끊겨도 브로커가 구독 정보와 밀린 메시지를 기억합니다. 이 기억을 세션(Session)이라고 합니다.
- **발행과 구독 모두 `QoS 1` 이상(`-q 1`):** QoS(Quality of Service)는 메시지를 얼마나 확실하게 전달할지 정하는 값입니다. 브로커는 둘 중 낮은 쪽에 맞춰 전달하고, Mosquitto는 기본 설정에서 `QoS 0` 메시지를 쌓지 않습니다.

쌓을 수 있는 메시지는 기본적으로 클라이언트 하나당 1,000개까지입니다.

## 보관 메시지와의 차이

현재 온도처럼 마지막 값만 필요하면, 발행할 때 `-r` 옵션을 붙여 보관 메시지(Retained Message)로 보냅니다. 브로커는 이 메시지를 저장했다가 토픽을 새로 구독하는 클라이언트에 바로 전달합니다.

| 구분 | 세션 유지 | 보관 메시지 |
| --- | --- | --- |
| 저장하는 메시지 | 끊긴 동안 온 `QoS 1`, `QoS 2` 메시지 | 토픽마다 마지막 보관 메시지 하나 |
| 전달하는 때 | 같은 클라이언트 ID로 다시 연결할 때 | 토픽을 새로 구독할 때 |
| 처음 구독하는 클라이언트 | 구독하기 전 메시지는 받지 못함 | 보관 메시지가 있으면 바로 받음 |

## QoS 1의 중복 전달

`QoS 1`은 메시지가 적어도 한 번 도착하도록 보장합니다. 브로커는 받았다는 확인 응답(`PUBACK`)이 올 때까지 메시지(`PUBLISH`)를 지우지 않습니다. `PUBACK`이 닿기 전에 연결이 끊기면, 세션을 유지한 채 다시 연결할 때 브로커가 같은 메시지를 한 번 더 보냅니다.

![QoS 1에서 같은 메시지를 두 번 받는 순서. 브로커가 보낸 메시지를 장치가 첫 번째로 받습니다. 장치가 보낸 확인 응답(PUBACK)이 브로커에 닿기 전에 연결이 끊깁니다. 장치가 다시 연결하면 브로커가 같은 메시지를 보내고, 장치는 두 번째로 받습니다.](../../assets/blog/mqtt-qos1-duplicate.svg)

메시지가 두 번 오는 경우를 막기 위해서는 `QoS 2`를 사용합니다. `QoS 2`는 메시지를 정확히 한 번(Exactly once) 전달하며, 발행과 구독 양쪽에 모두 설정해야 합니다.

## 참고 자료

- [MQTT Version 3.1.1 — OASIS Standard](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html)
- [mosquitto_sub man page — Eclipse Mosquitto](https://mosquitto.org/man/mosquitto_sub-1.html)
- [mosquitto_pub man page — Eclipse Mosquitto](https://mosquitto.org/man/mosquitto_pub-1.html)
- [mosquitto.conf man page — Eclipse Mosquitto](https://mosquitto.org/man/mosquitto-conf-5.html)
