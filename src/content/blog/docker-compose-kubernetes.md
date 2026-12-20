---
title: 'Docker Compose와 Kubernetes의 차이 — 컨테이너를 실행하고 복구하는 방식'
description: '한 컴퓨터에서 컨테이너를 묶어 실행하는 Docker Compose와 여러 컴퓨터에 걸쳐 파드를 배치·유지하는 Kubernetes의 동작 차이를 비교한 글.'
order: 4
category: Docker
tags: [Docker, Docker Compose, Kubernetes]
draft: false
sample: false
---

컨테이너 하나가 종료되었을 때는 Docker Compose와 Kubernetes 모두 그 컨테이너를 다시 시작할 수 있습니다. 하지만 컨테이너를 실행하던 컴퓨터가 멈추면, Docker Compose에서는 그 컴퓨터가 다시 켜질 때까지 컨테이너도 멈춰 있습니다. Kubernetes는 컴퓨터 여러 대를 함께 관리하므로, 한 대가 멈추면 나머지 컴퓨터에서 같은 컨테이너를 새로 실행합니다.

## 이미지와 컨테이너

컨테이너(Container)를 실행하려면 먼저 이미지(Image)가 있어야 합니다. 이미지에는 프로그램과 필요한 라이브러리, 처음 실행할 명령이 들어 있습니다. 예를 들어 웹 서버 프로그램 `nginx`의 이미지가 하나 있으면, `nginx` 컨테이너를 여러 개 실행할 수 있습니다. 컨테이너는 컴퓨터에서 실행되는 프로세스이지만, 기본적으로 파일 시스템과 네트워크는 저마다 따로 사용합니다.

터미널에 `docker` 명령을 입력하면, Docker Engine의 백그라운드 프로그램 `dockerd`가 요청을 받아 컨테이너를 시작하거나 멈춥니다. Docker로 만든 이미지는 Kubernetes에서도 그대로 쓸 수 있습니다.

## Docker Compose의 실행 방식

컨테이너를 하나씩 따로 실행하는 대신, Docker Compose에서는 YAML 파일 하나에 서비스(`services`)별로 설정을 적습니다. `docker compose up`을 실행하면 파일에 적은 컨테이너가 모두 시작되고, 네트워크를 따로 적지 않았다면 기본 네트워크 하나에 함께 연결됩니다. 이 네트워크에서는 Docker의 내부 DNS가 서비스 이름(`web`, `db` 등)에 맞는 IP 주소를 알려 줍니다.

재시작 정책(Restart Policy)을 `restart: always`로 적으면, 직접 멈추지 않은 컨테이너가 종료되었을 때 Docker Engine이 다시 시작합니다. `deploy.replicas`(또는 `--scale`)를 지정하면 같은 컨테이너를 여러 개 실행합니다.

```yaml
services:
  web:
    image: nginx:1.30
    restart: always
    deploy:
      replicas: 2
```

위 예제처럼 `replicas`를 늘려도, 컨테이너는 모두 같은 컴퓨터에서 실행됩니다.

## Kubernetes의 실행 방식

Kubernetes는 여러 컴퓨터를 클러스터(Cluster) 하나로 묶습니다. 이 가운데 컨테이너가 실행되는 컴퓨터를 노드(Node)라고 하고, 노드에서는 `containerd` 같은 컨테이너 런타임(Container Runtime)이 컨테이너를 실행합니다.

노드에 배치하는 가장 작은 단위는 파드(Pod)입니다. 파드 하나에는 컨테이너가 하나 이상 들어가고, 같은 파드의 컨테이너는 IP 주소를 함께 사용합니다. 파드를 새로 만들면 IP 주소도 새로 배정됩니다.

파드의 목표 개수(`replicas`)는 디플로이먼트(Deployment)에 적습니다. 클러스터를 관리하는 컨트롤 플레인(Control Plane)은 파드가 목표보다 모자라면 새로 만들고, 어느 노드에서 실행할지도 정합니다.

파드가 교체되면 IP 주소가 바뀌므로, 요청을 보낼 고정 주소는 서비스(Service)로 따로 만듭니다. 서비스는 가상 IP와 DNS 이름을 유지하면서, 이름표인 레이블(Label)이 일치하고 준비된 파드에 요청을 전달합니다. Compose의 서비스와 이름은 같지만 하는 일은 다릅니다.

아래 설정은 `nginx` 파드의 목표 개수를 2개로 정합니다. `selector`에는 개수를 셀 파드의 레이블을, `template`에는 새로 만들 파드의 내용을 적습니다. 재시작 정책(`restartPolicy`)을 적지 않으면 기본값인 `Always`가 쓰입니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-deployment
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: nginx
          image: nginx:1.30
```

## 장애가 났을 때의 동작 차이

앞의 두 예제에서 `nginx` 컨테이너만 종료되면, 재시작 정책에 따라 같은 컴퓨터에서 다시 시작됩니다. Kubernetes에서도 이때는 파드를 새로 만들지 않습니다. 노드마다 실행되는 `kubelet`이 파드 안의 컨테이너만 다시 시작하므로, 파드의 이름과 IP 주소가 그대로입니다.

하지만 컴퓨터가 멈추면 Docker Compose에서는 컨테이너를 다시 시작할 Docker Engine도 함께 멈춥니다. 그래서 `restart: always`를 적은 컨테이너도 컴퓨터를 다시 켜고 Docker Engine이 시작된 뒤에야 실행됩니다.

Kubernetes에서는 노드 하나가 멈춰도 다른 노드의 파드는 계속 실행됩니다. 컨트롤 플레인이 정상이면 멈춘 노드의 파드를 대신할 새 파드도 만들지만, 바로 만들지는 않습니다. 기본 설정에서는 50초 동안 응답이 없는 노드를 연결이 끊긴 것으로 표시하고, 5분을 더 기다린 뒤 교체를 시작합니다. 새 파드는 CPU와 메모리가 남은 다른 노드가 있어야 실행됩니다.

![서버 한 대가 멈췄을 때의 비교. Docker Compose는 서버가 한 대뿐이라 컨테이너 두 개가 모두 중단됩니다. Kubernetes는 멈춘 노드 1의 파드만 중단되고, 노드 2에서는 기존 파드가 계속 실행되며 50초와 5분이 지난 뒤 새 파드가 만들어집니다.](../../assets/blog/server-failure-compose-kubernetes.svg)

## 두 방식의 차이

| 구분 | Docker Compose (단일 호스트) | Kubernetes |
| --- | --- | --- |
| 실행 범위 | 단일 서버 (Docker Engine 1대) | 여러 노드를 묶은 클러스터 |
| 최소 배치 단위 | 개별 컨테이너 | 컨테이너 묶음인 파드 |
| 컨테이너 종료 시 | `restart`에 따라 `dockerd`가 재시작 | `restartPolicy`에 따라 `kubelet`이 재시작 |
| 서버 1대 중단 시 | 중단. Docker Engine이 다시 시작되면 `restart`에 따라 시작 | 유예 시간(기본 50초 + 5분) 뒤 다른 노드에 새 파드 생성 |
| 개수 자동 증감 | 고정 개수 지정 (`replicas`, `--scale`) | HorizontalPodAutoscaler를 설정하면 부하에 따라 조절 |

## 규모가 작을 때 Kubernetes가 과한 이유

서버가 한 대뿐이면 새 파드를 실행할 다른 노드가 없어서, Kubernetes를 써도 그 서버가 다시 켜질 때까지 기다려야 합니다. 여기에 컨트롤 플레인과 `kubelet`을 실행할 CPU와 메모리도 따로 필요합니다.

설정할 항목도 늘어납니다. Docker Compose에서는 파일에 `web` 항목 하나만 적어도 다른 컨테이너가 `web`이라는 이름으로 접속할 수 있습니다. Kubernetes에서는 디플로이먼트 외에 서비스도 만들고, 서비스의 `selector`를 파드의 레이블과 맞춰야 고정된 이름으로 접속할 수 있습니다.

## 참고 자료

- [What is a container? — Docker Docs](https://docs.docker.com/learn/content/what-is-a-container/)
- [Docker Engine — Docker Docs](https://docs.docker.com/engine/)
- [Docker Compose — Docker Docs](https://docs.docker.com/compose/)
- [Networking in Compose — Docker Docs](https://docs.docker.com/compose/how-tos/networking/)
- [Compose Services — Docker Docs](https://docs.docker.com/reference/compose-file/services/)
- [Compose Deploy Specification — Docker Docs](https://docs.docker.com/reference/compose-file/deploy/)
- [Start containers automatically — Docker Docs](https://docs.docker.com/engine/containers/start-containers-automatically/)
- [Deploy a stack to a swarm — Docker Docs](https://docs.docker.com/engine/swarm/stack-deploy/)
- [Cluster Architecture — Kubernetes Docs](https://kubernetes.io/docs/concepts/architecture/)
- [Container Runtimes — Kubernetes Docs](https://kubernetes.io/docs/setup/production-environment/container-runtimes/)
- [Dockershim FAQ — Kubernetes Blog](https://kubernetes.io/blog/2022/02/17/dockershim-faq/)
- [Pods — Kubernetes Docs](https://kubernetes.io/docs/concepts/workloads/pods/)
- [Pod Lifecycle — Kubernetes Docs](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Nodes — Kubernetes Docs](https://kubernetes.io/docs/concepts/architecture/nodes/)
- [kube-controller-manager — Kubernetes Docs](https://kubernetes.io/docs/reference/command-line-tools-reference/kube-controller-manager/)
- [Taints and Tolerations — Kubernetes Docs](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)
- [Deployments — Kubernetes Docs](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [Service — Kubernetes Docs](https://kubernetes.io/docs/concepts/services-networking/service/)
- [Horizontal Pod Autoscaling — Kubernetes Docs](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)
