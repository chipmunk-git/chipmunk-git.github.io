# 오신희 포트폴리오

임베디드와 로보틱스를 공부하며 만든 프로젝트와 기술 기록을 모은 개인 사이트입니다.

**[chipmunk-git.github.io](https://chipmunk-git.github.io/)**

| 메뉴 | 내용 |
| --- | --- |
| [Home](https://chipmunk-git.github.io/) | 소개, 학력, 자격증, 교육, 기술 |
| [Projects](https://chipmunk-git.github.io/projects/) | 프로젝트별 구조, 참여 범위, 문제 해결 과정 |
| [Blog](https://chipmunk-git.github.io/blog/) | 부품과 기술을 공부하며 정리한 글 |
| [Quiz](https://chipmunk-git.github.io/quiz/) | C/C++, MCU, 운영체제, 통신, 로봇 분야의 개념 퀴즈 |

## 사용 기술

- [Astro](https://astro.build/) 7, TypeScript, Markdown
- Node.js 24
- GitHub Actions, GitHub Pages

## 폴더 구조

```text
src/
  content/projects/   프로젝트 글
  content/blog/       블로그 글
  data/quiz/          퀴즈 문항
  config/             사이트 설정과 프로필
  assets/             사진과 구성도
  pages/              화면별 경로
  layouts/            공통·프로젝트·블로그 레이아웃
  components/         헤더, 카드, 목차, 테마 변경 버튼
  content.config.ts   글 머리말(front matter) 규칙
scripts/check-links.mjs        내부 링크 검사
.github/workflows/deploy.yml   빌드와 배포
```

## 실행 방법

```sh
npm ci
npm run dev
```

개발 서버 주소는 `http://localhost:4321/`입니다.

```sh
npm run build
npm run preview
```

`npm run build`는 타입 검사, 정적 페이지 생성, 내부 링크 검사를 차례로 실행합니다. 만든 결과는 `npm run preview`로 볼 수 있습니다.

## 글 추가

1. `src/content/projects/` 또는 `src/content/blog/`에 Markdown 파일을 만듭니다. 파일 이름이 글 주소가 됩니다.
2. 글 머리말에 `title`, `description`, `order`를 적습니다. `order`는 숫자가 클수록 목록 위에 나오고, 공개 글끼리 겹치면 빌드가 실패합니다.
3. 공개할 때 `draft: false`를 적습니다. 적지 않으면 비공개 초안으로 남습니다.

프로젝트 글은 `src/content/projects/sample-project.md`를 복사해 시작할 수 있습니다. 복사한 뒤에는 `sample: true`와 예시 안내문을 지웁니다.

## 배포

`master` 브랜치에 push하면 GitHub Actions가 사이트를 빌드해 GitHub Pages에 배포합니다.
