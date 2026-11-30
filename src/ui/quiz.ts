// 퀴즈 화면 렌더링
// 게임 규칙은 core/session.js가, 시간 계산은 core/timer.js가 갖고 있다.
// 이 파일은 그 값들을 화면에 그리고 사용자 입력을 로직으로 넘기는 일만 한다.

import { CATEGORIES, WARNING_THRESHOLD_MS } from '../constants.js';
import { createQuestionTimer, type QuestionTimer } from '../core/timer.js';
import { playCorrect, playTimeout, playWrong } from '../audio.js';
import { need, needOne } from '../dom.js';
import { announce } from './screens.js';
import { trapFocus } from './accessibility.js';
import { createArena } from './arena.js';
import { choiceLayout } from './choice-layout.js';
import { answerLines, feedbackScrollTarget } from './feedback-view.js';
import { timeLimitLabel } from './time-limit.js';
import { arenaRuleHint } from './round-rules.js';
import type { Point } from './walker.js';
import type { QuizSession } from '../core/session.js';
import type { AnswerRecord, Question } from '../types.js';

/** 키보드로 보기를 선택할 때 쓰는 키 (FR-3.5) */
const CHOICE_KEYS = ['1', '2', '3', '4'];

/** 채점 뒤 다음 문제로 넘어가는 키. 캐릭터 조작 안내와 같아야 한다. */
const NEXT_KEYS = ['Enter', ' '];

/** 전체 도전에서 문항마다 분야 칩에 붙일 이름 (FR-2.2) */
const CATEGORY_NAMES = new Map(CATEGORIES.map((category) => [category.id, category.name]));

/** app.ts가 넘겨주는 콜백 뭉치 */
export interface QuizScreenDeps {
  onExit: () => void;
  onComplete: (session: QuizSession) => void;
  /**
   * 나가기 확인의 «나가고 푼 문제 해설 보기» (N04). 판은 이미 접혔고(세션·타이머·시트·무대) 넘겨받은 세션은
   * 끝까지 풀지 않은 판이다 — 받는 쪽은 그것을 기록하지 않는다 (FR-3.6). 마지막 문제까지 답한 판은
   * 여기로 오지 않고 `onComplete` 로 간다
   */
  onReview: (session: QuizSession) => void;
}

/** 나가기 확인의 «나가고 푼 문제 해설 보기» 이름. 몇 문제인지 누르기 전에 말한다 (N04) */
export function exitReviewLabel(answered: number): string {
  return `나가고 푼 문제 ${answered}개 해설 보기`;
}

/**
 * 마지막 문제까지 답한 뒤 나가기 확인의 덧붙은 행동 이름 (N04). 그 판은 끝까지 푼 판이라 «기록 없는 푼 문제»가
 * 아니라 피드백의 「결과 보기」와 같은 길로 결과 화면에 간다 — 기록이 남고 전체 풀이도 거기 있다
 */
export const EXIT_FINISHED_LABEL = '결과 보기';

/** 판을 열 때 화면이 받는 것 */
export interface QuizRoundView {
  categoryLabel: string;
  /**
   * 무대 아래 규칙 한 줄을 짧은 touch·좁은 화면에서도 접지 않을까 (U01). 처음 몇 판만 참이고
   * 세는 것은 app.ts 다. 생략하면 예전처럼 접는다.
   */
  pinRules?: boolean;
  /**
   * 답을 확정한 뒤 피드백에 붙일 저장 한 줄 (오늘의 퀴즈). 확정 직후에 읽는다 — 저장을 마친 뒤의 말이다.
   * 생략하거나 null 이면 줄을 숨긴다(일반 판에는 없다)
   */
  saveNote?: () => string | null;
  /**
   * 나가기 확인의 본문 (오늘의 퀴즈). **확인창을 열 때마다** 부른다 — 판을 연 뒤에 저장이 실패하거나 회복하면
   * 그 순간의 말이어야 한다(한때 판을 열 때 정한 글 하나라, 메모리에만 있는 답을 «저장돼요»라고 했다).
   * 생략하면 일반 판의 말(«기록도 남지 않아요»)이다
   */
  exitNote?: () => string;
}

export interface QuizScreen {
  /**
   * 새 판을 화면에 올린다.
   * @param newSession core/session.js가 만든 세션
   */
  start(newSession: QuizSession, view: QuizRoundView): void;

  /** 무대에서 쓸 캐릭터를 갈아 끼운다. 홈에서 고른 것이 여기로 온다 */
  setCharacter(id: string): void;

  /**
   * 이 화면 밖의 대화상자(앱 바의 설정)가 닫힌 직후에 부른다.
   *
   * 열려 있는 동안 뒤에서 시간이 끝났으면 결과 패널과 「다음 문제」로 이어 가고 참을 돌려준다 —
   * 그때는 대화상자가 연 자리로 포커스를 돌려주지 않는다. 시간은 대화상자 뒤에서도 흐른다 (FR-3.12).
   */
  resumeAfterDialog(): boolean;

  /**
   * 판을 접고 화면을 정리한다.
   *
   * **다른 화면으로 옮길 때 반드시 부른다.** 퀴즈는 제 안에서 나가는 길
   * (나가기·완주)만 정리했는데, 그 길을 거치지 않고 화면이 바뀌면 **세션과
   * 타이머가 살아남는다.** 그러면 로비에서 방 이름을 적는 중에 「시간 초과입니다」가
   * 뜨고, 피드백 시트는 `<main>` 밖이라 어느 화면에서든 보인다.
   *
   * 이미 접혀 있으면 아무 일도 하지 않으므로 어디서 불러도 안전하다.
   */
  hide(): void;
}

export function createQuizScreen({ onExit, onComplete, onReview }: QuizScreenDeps): QuizScreen {
  const el = {
    screen: needOne<HTMLElement>('[data-screen="quiz"]'),
    category: need('quiz-category'),
    position: need('quiz-position'),
    progress: need('progress'),
    progressFill: need('progress-fill'),
    timer: need('timer'),
    timerFill: need('timer-fill'),
    timerText: need('timer-text'),
    question: need('question-text'),
    // 질문 제목의 aria-describedby. 포커스가 문항으로 올 때 «문항당 N초»를 함께 읽는다
    questionLimit: need('question-time-limit'),
    // 조작법 대화상자의 시간 규칙. 제한 없음이면 «시간이 다 되면 밟은 칸이 답» 규칙이 없다
    helpTimeLimit: need('help-time-limit'),
    helpRuleTimed: need('help-rule-timed'),
    helpRuleUntimed: need('help-rule-untimed'),
    // 무대 아래 규칙 한 줄 (U01). 처음 몇 판은 짧은 화면에서도 접지 않는다(data-pinned)
    hint: need('arena-hint'),
    hintRule: need('arena-hint-rule'),
    choices: need('choices'),
    feedback: need('feedback'),
    verdict: need('feedback-verdict'),
    answer: need('feedback-answer'),
    answerCorrect: needOne<HTMLElement>('#feedback-answer [data-kind="correct"] .feedback__answer-text'),
    answerMine: needOne<HTMLElement>('#feedback-answer [data-kind="mine"] .feedback__answer-text'),
    explanation: need('feedback-explanation'),
    nextButton: need('next-button'),
    nextLabel: need('next-label'),
    exitButton: need('quiz-exit'),
    dialog: need('exit-dialog'),
    dialogCancel: need('exit-cancel'),
    dialogConfirm: need('exit-confirm'),
    dialogReview: need<HTMLButtonElement>('exit-review'),
    dialogBody: need('exit-dialog-body'),
    saveNote: need('feedback-save'),
  };

  /** 일반 판의 나가기 확인 본문. 오늘의 퀴즈가 바꿔 쓴 뒤 다음 판에서 되돌린다 */
  const defaultExitNote = el.dialogBody.textContent ?? '';
  /** 이 판의 저장 한 줄 (오늘의 퀴즈). 일반 판에는 없다 */
  let saveNote: (() => string | null) | null = null;
  /** 이 판의 나가기 확인 본문 (오늘의 퀴즈). 일반 판에는 없다 */
  let exitNote: (() => string) | null = null;

  /** 나가기 확인 본문을 지금의 말로 쓴다. 판을 열 때와 확인창을 열 때 부른다 */
  function renderExitBody(): void {
    el.dialogBody.textContent = exitNote?.() ?? defaultExitNote;
  }

  /** 판마다 새로 만든다. 문항 시간은 판을 여는 순간 정해진다 (FR-3.7) */
  let timer: QuestionTimer = createQuestionTimer();

  // 캐릭터 무대. 고른 번호를 넘겨줄 뿐이고 채점에는 관여하지 않는다.
  const arena = createArena({
    onChoose: (index) => selectChoice(index),
    // 캐릭터가 위 보기 버튼 위에 서도 같은 번호로 본다
    getChoiceNodes: () => el.choices.querySelectorAll('.choice'),
    // 도움말을 보는 동안 시간이 끝났다면 닫는 즉시 결과 패널로 이어 간다.
    onDialogClose: () => {
      if (!el.feedback.hidden && feedbackWaitingForDialogClose) {
        feedbackWaitingForDialogClose = false;
        revealFeedback();
      }
    },
  });

  /**
   * 지금 돌고 있는 판. 화면을 떠나면 null이다.
   *
   * 아래 그리기 함수들은 «판이 있을 때만» 불린다 — 들어오는 길목(selectChoice·
   * handleTimeout·goNext)이 모두 `if (!session) return`으로 막고, renderQuestion은
   * start와 goNext에서만 불린다. TS는 클로저 변수를 그만큼 좁혀 주지 못하므로
   * 그 안에서는 `!`로 «여기서는 반드시 있다»를 적는다.
   */
  let session: QuizSession | null = null;
  let categoryLabel = '';
  let frameId: number | null = null;
  /** 초 단위 표시가 바뀔 때만 텍스트를 고쳐 쓰기 위한 기억값 */
  let lastShownSeconds: number | null = null;
  /** 문항마다 시간 경고를 한 번만 알리기 위한 표시 */
  let warned = false;
  /** 다이얼로그를 연 버튼. 닫을 때 포커스를 되돌려 준다 */
  let dialogOpener: HTMLElement | null = null;
  /** 피드백 레이아웃 전 캐릭터 발의 arena 내부 상대 좌표 */
  let feedbackCharacterAnchor: Point | null = null;
  /** 열린 dialog 뒤에서 timeout 결과가 나와, 닫을 때 다음 버튼으로 이어야 하는가 */
  let feedbackWaitingForDialogClose = false;

  // ── 타이머 표시 ────────────────────────────────────────────────

  function renderTimer(remainingMs: number): void {
    const limitMs = timer.limitMs;
    if (limitMs === null) {
      renderUntimed();
      return;
    }
    const remaining = Math.max(remainingMs, 0);
    el.timerFill.style.transform = `scaleX(${remaining / limitMs})`;

    const seconds = Math.ceil(remaining / 1000);
    if (seconds === lastShownSeconds) return;
    lastShownSeconds = seconds;

    // 경고는 색상뿐 아니라 아이콘·문구로도 알린다 (FR-3.9).
    // 아이콘(시계 → 경고 삼각형)은 디자인 층이 timer--warning 을 보고 바꿔 그린다
    const isWarning = remaining <= WARNING_THRESHOLD_MS;
    el.timer.classList.toggle('timer--warning', isWarning);
    // 재촉하지 않고 남은 양만 말한다. 제한 시간은 경쟁 요소가 아니다 (PRD 2.1)
    el.timerText.textContent = isWarning ? `${seconds}초 남았어요` : `남은 시간 ${seconds}초`;

    // 남은 시간 글은 라이브 리전이 아니라 저절로 낭독되지 않는다 — 브라우즈 모드에서
    // 찾아 읽을 수만 있다. 1초마다 읽히면 문제를 들을 수 없다.
    // 남은 시간이 얼마 없다는 사실만 문항당 한 번 알린다.
    if (isWarning && !warned) {
      warned = true;
      announce('시간이 얼마 남지 않았어요.');
    }
  }

  /**
   * 제한 없음 (FR-3.7). 셀 것이 없어 글을 한 번만 쓰고, 막대는 디자인 층이 거둔다.
   * 남은 5초 경고도, 시간 초과도 없다 — 칸에 서 있기만 해서는 답이 나가지 않는다.
   */
  function renderUntimed(): void {
    el.timer.classList.remove('timer--warning');
    el.timerText.textContent = '시간 제한 없음';
  }

  // 매 프레임 남은 시간을 "다시 계산"한다. 프레임이 밀리거나 탭이 백그라운드로
  // 내려갔다 와도 timer가 시작 시각 기준으로 답하므로 시간이 어긋나지 않는다.
  function startTicking(): void {
    stopTicking();
    // 제한 없음이면 프레임을 돌리지 않는다. 시간 초과로 가는 길(handleTimeout)이 아예 없다
    if (timer.limitMs === null) {
      renderUntimed();
      return;
    }
    const tick = () => {
      const remaining = timer.remainingMs();
      renderTimer(remaining);
      if (remaining <= 0) {
        frameId = null;
        handleTimeout();
        return;
      }
      frameId = requestAnimationFrame(tick);
    };
    tick();
  }

  function stopTicking(): void {
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
  }

  // ── 문제 렌더링 ────────────────────────────────────────────────

  function renderChoices(question: Question): void {
    el.choices.replaceChildren();
    // 넷이 모두 짧으면 좁은 화면에서도 2×2로 놓는다. 배치는 CSS 가 이 표시를 보고 정한다
    el.choices.dataset.layout = choiceLayout(question.choices);

    question.choices.forEach((text, index) => {
      const item = document.createElement('li');

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice';

      const key = document.createElement('span');
      key.className = 'choice__key';
      key.textContent = String(index + 1);
      key.setAttribute('aria-hidden', 'true'); // 번호는 시각·단축키용 표시다

      const label = document.createElement('span');
      label.className = 'choice__text';
      label.textContent = text;

      const mark = document.createElement('span');
      mark.className = 'choice__mark';

      button.append(key, label, mark);
      button.addEventListener('click', () => selectChoice(index));

      item.append(button);
      el.choices.append(item);
    });
  }

  function updateProgress(): void {
    const percent = Math.round(session!.progressRatio * 100);
    el.progressFill.style.width = `${percent}%`;
    el.progress.setAttribute('aria-valuenow', String(percent));
  }

  /**
   * 피드백 시트를 닫고, 그만큼 두었던 아래 여백도 거둔다.
   *
   * **화면을 떠날 때는 반드시 부른다.** 시트는 `<main>` 밖에 있어(그래야 z-index 없이
   * 위에 온다) 퀴즈 화면이 숨겨져도 따라 사라지지 않는다 — 조작법 대화상자와 같은
   * 이유이고, 놓치면 결과 화면이나 홈 위에 그대로 남는다.
   */
  function hideFeedback(): void {
    const wasVisible = !el.feedback.hidden;
    el.feedback.hidden = true;
    el.feedback.classList.remove('feedback--correct', 'feedback--wrong');
    feedbackCharacterAnchor = null;
    feedbackWaitingForDialogClose = false;
    // 피드백은 문서 흐름에서 화면 뒤에 이어진다. 다음 문제·결과로 갈 때 그 위치에
    // 스크롤이 남으면 새 화면의 머리말을 건너뛰므로 맨 위로 되돌린다.
    if (wasVisible) window.scrollTo(0, 0);
  }

  /**
   * 결과 패널 끝이 보일 만큼만 문서를 옮긴다 (PRD 2.1 «해설을 읽으며», FR-4.3).
   *
   * 질문 머리가 화면 위로 넘어가지 않는 한도 안에서 가장 적게 움직인다. 질문과 패널 끝을
   * 한 화면에 함께 담을 수 없을 때만 예전처럼 패널 끝에 맞춘다 — 포커스가 간
   * 「다음 문제」는 언제나 보여야 한다. 고정 시트로 바꾸지 않는다: 패널은 문서 흐름에 있다.
   */
  function scrollFeedbackIntoView(): void {
    const target = feedbackScrollTarget({
      scrollY: window.scrollY,
      viewportHeight: window.innerHeight,
      panelBottom: el.feedback.getBoundingClientRect().bottom,
      questionTop: el.question.getBoundingClientRect().top,
    });
    if (target === null) el.feedback.scrollIntoView({ block: 'end' });
    else if (target !== window.scrollY) window.scrollTo(0, target);
  }

  /** 결과 패널까지 문서를 옮기고 새 arena의 같은 상대 위치에 fixed 캐릭터를 복원한다. */
  function revealFeedback(focusNext = true): void {
    if (focusNext && el.dialog.hidden && !arena.isDialogOpen() && !anyDialogOpen()) {
      el.nextButton.focus({ preventScroll: true });
    }
    scrollFeedbackIntoView();
    if (feedbackCharacterAnchor) arena.restoreCharacterAnchor(feedbackCharacterAnchor);
  }

  function renderQuestion(): void {
    const question = session!.currentQuestion();

    // 전체 도전은 분야가 섞여 나오므로 칩이 문항마다 그 분야를 함께 말한다 (FR-2.2, FR-5.6).
    // 분야 색은 칠하지 않는다 — 분야 색은 아이콘 칸에만 쓴다 (docs/design-system.md §1)
    const categoryName = session!.mode === 'all' ? CATEGORY_NAMES.get(question.category) : undefined;
    el.category.textContent = categoryName ? `${categoryLabel} · ${categoryName}` : categoryLabel;
    el.position.textContent = `${session!.position}/${session!.total}`;
    el.position.setAttribute('aria-label', `전체 ${session!.total}문제 중 ${session!.position}번 문제`);
    el.question.textContent = question.question;

    updateProgress();
    renderChoices(question);
    arena.reset(question.choices.length);

    hideFeedback();

    // 문제가 화면에 나타나는 지금이 타이머 시작 시점이다 (FR-3.8)
    lastShownSeconds = null;
    warned = false;
    timer.start();
    startTicking();

    // 문제로 포커스를 옮겨 스크린리더가 새 문항을 읽게 한다.
    // 여기서 Tab을 누르면 곧바로 첫 보기로 간다.
    el.question.focus({ preventScroll: true });
  }

  // ── 응답 처리 ──────────────────────────────────────────────────

  function selectChoice(index: number): void {
    if (!session || session.isAnswered()) return;
    timer.stop();
    showFeedback(session.submit({ choiceIndex: index, elapsedMs: timer.elapsedMs() }));
  }

  function handleTimeout(): void {
    // 제한 없음이면 시간 초과가 없다 (FR-3.7). startTicking 이 이리로 오지 않지만 한 번 더 막는다
    const limitMs = timer.limitMs;
    if (!session || session.isAnswered() || limitMs === null) return;
    timer.stop();

    // 시간이 다 됐을 때 «밟고 있는 칸»이 답이다.
    // 십자 한가운데에서 시작하므로, 움직이지 않았으면 밟은 칸이 없어 null이 된다.
    // 즉 가만히 있으면 시간 초과 오답이다.
    const standing = arena.standingIndex();

    // choiceIndex가 null이면 시간 초과다. 오답과 똑같이 정답과 해설을 보여준다 (FR-3.10)
    showFeedback(session.submit({ choiceIndex: standing, elapsedMs: limitMs }));
  }

  function showFeedback(record: AnswerRecord): void {
    stopTicking();
    renderTimer(timer.remainingMs()); // 멈춘 시점의 남은 시간으로 고정
    feedbackCharacterAnchor = arena.captureCharacterAnchor();

    const question = session!.currentQuestion();
    const buttons = el.choices.querySelectorAll<HTMLButtonElement>('.choice');

    buttons.forEach((button, index) => {
      button.disabled = true; // 같은 문제를 다시 풀 수 없다 (FR-3.3)
      const mark = button.querySelector('.choice__mark')!;

      // ✓ ✗ 표식은 디자인 층이 상태 클래스를 보고 아이콘으로 그린다. 글에는 뜻만 남긴다
      if (index === question.answerIndex) {
        button.classList.add('choice--correct');
        mark.textContent = '정답';
      } else if (index === record.choiceIndex) {
        button.classList.add('choice--wrong');
        mark.textContent = '오답';
      } else {
        button.classList.add('choice--muted');
      }
    });

    updateProgress();

    // 무대에도 같은 결과를 칠한다. 정답이 몇 번인지는 여기서 알려준다
    arena.showOutcome({
      answerIndex: question.answerIndex,
      chosenIndex: record.choiceIndex,
      correct: record.correct,
    });

    el.feedback.classList.add(record.correct ? 'feedback--correct' : 'feedback--wrong');

    // **먼저 펼치고 넣는다.** 숨긴 채로 라이브 리전을 채우면 낭독되지 않는다.
    // 정답 줄도 같다 — 틀렸으면 먼저 드러내고 글을 넣는다. 맞았으면 판정과 보기 표시로
    // 충분해 접어 패널 높이를 아낀다.
    // 같은 태스크 안에서 내용까지 채우므로 이전 문항의 피드백이 비치지는 않는다.
    // 자동 전환 없이 「다음 문제」를 눌러야 넘어간다 (FR-4.4)
    el.feedback.hidden = false;
    el.answer.hidden = record.correct;

    if (record.correct) {
      el.verdict.textContent = '정답이에요';
      playCorrect();
    } else if (record.timedOut) {
      el.verdict.textContent = '시간 초과예요';
      playTimeout();
    } else {
      el.verdict.textContent = '아쉬워요, 오답이에요';
      playWrong();
    }
    // 오답·시간 초과는 무엇이 정답이고 무엇을 골랐는지 글로 말한다 (FR-4.2, FR-3.10)
    if (!record.correct) {
      const lines = answerLines(question, record.choiceIndex);
      el.answerCorrect.textContent = lines.correct;
      el.answerMine.textContent = lines.mine;
    }
    el.explanation.textContent = question.explanation;
    // 저장 한 줄 (오늘의 퀴즈). 확정이 저장을 마친 뒤라 지금 읽는 말이 곧 저장 결과다
    const saved = saveNote?.() ?? null;
    el.saveNote.hidden = saved === null;
    el.saveNote.textContent = saved ?? '';

    // 버튼이 아니라 글자 span만 바꾼다. 버튼째 갈아치우면 Enter 표시가 지워진다
    el.nextLabel.textContent = session!.hasNext() ? '다음 문제' : '결과 보기';

    // 열린 dialog의 focus trap은 건드리지 않는다. timeout이 뒤에서 났을 때만
    // dialog가 닫히는 순간 다음 버튼으로 이어 간다.
    feedbackWaitingForDialogClose = !el.dialog.hidden || arena.isDialogOpen() || anyDialogOpen();
    // 나가기 확인 뒤에서 시간이 끝났으면 방금 그 문제도 «푼 문제»다. 열린 확인창의 행동을 맞춘다
    if (!el.dialog.hidden) renderExitReview();
    revealFeedback(!feedbackWaitingForDialogClose);
  }

  function goNext(): void {
    if (!session || !session.isAnswered()) return;

    if (session.hasNext()) {
      session.goNext();
      renderQuestion();
      return;
    }

    const finished = session;
    session = null;
    stopTicking();
    hideFeedback();
    // 화면을 떠나므로 조작법 대화상자도 함께 닫는다.
    // 열어 둔 채 나가면 다음 화면 위에 남아 화면을 덮고 포커스를 가둔다.
    arena.closeDialog();
    arena.setEnabled(false);
    onComplete(finished);
  }

  // ── 나가기 확인 (FR-3.6) ───────────────────────────────────────
  // window.confirm 대신 페이지 안 다이얼로그를 쓴다. 확인하는 동안에도
  // 타이머는 계속 흐른다. 일시정지는 제공하지 않는다 (FR-3.12).

  /** 마지막 문제까지 답했는가 — 남은 것은 「결과 보기」뿐인, 끝까지 푼 판이다 */
  function everyQuestionAnswered(): boolean {
    return session !== null && session.isAnswered() && !session.hasNext();
  }

  /**
   * «나가고 푼 문제 해설 보기» (N04). 한 문제라도 답했을 때만 보인다 — 답한 문제가 없으면 볼 것이 없다.
   * 지금 문항에 답한 뒤(해설을 보는 중)면 그 문제도 센다. 확인창이 열린 동안에도 시간은 흘러(FR-3.12)
   * 뒤에서 시간 초과가 나면 하나 늘어나므로 그때도 다시 부른다(`showFeedback`).
   * 마지막 문제까지 답했으면 «결과 보기»다 — 다 푼 판을 «기록 없는 푼 문제»로 버리게 하지 않는다.
   */
  function renderExitReview(): void {
    const answered = session?.getAnswers().length ?? 0;
    el.dialogReview.hidden = answered === 0;
    el.dialogReview.textContent = everyQuestionAnswered() ? EXIT_FINISHED_LABEL : exitReviewLabel(answered);
  }

  function openExitDialog(): void {
    dialogOpener = document.activeElement as HTMLElement | null;
    renderExitBody();
    renderExitReview();
    el.dialog.hidden = false;
    el.dialogCancel.focus();
  }

  function closeExitDialog(): void {
    if (el.dialog.hidden) return;
    el.dialog.hidden = true;
    if (!el.feedback.hidden && feedbackWaitingForDialogClose) {
      feedbackWaitingForDialogClose = false;
      revealFeedback();
    } else if (dialogOpener && document.contains(dialogOpener)) {
      // 답을 낸 뒤 사용자가 새로 연 dialog는 원래 opener로 돌아간다.
      dialogOpener.focus();
    }
    dialogOpener = null;
  }

  /** 판을 접는다. 나가기와 «나가고 푼 문제 해설 보기»가 같이 쓴다. 접은 판을 돌려준다 */
  function abandonRound(): QuizSession | null {
    const abandoned = session;
    el.dialog.hidden = true;
    dialogOpener = null;
    stopTicking();
    session = null;
    hideFeedback();
    arena.closeDialog(); // 같은 이유로 여기서도 닫는다
    arena.setEnabled(false);
    return abandoned;
  }

  function confirmExit(): void {
    abandonRound();
    onExit();
  }

  /**
   * 나가면서 푼 문제를 본다 (N04). 판을 나가기와 똑같이 접은 뒤 그 판을 넘긴다 — 결과 화면으로 가는
   * 완주(`goNext` → `onComplete`)가 아니므로 기록도 최고 점수 비교도 없다 (FR-3.6).
   *
   * 마지막 문제까지 답했으면(이름이 «결과 보기»다) 끝까지 푼 판이다. 그때는 확인창만 닫고 피드백의
   * 「결과 보기」와 같은 완주 길로 간다 — 결과 화면이 전체 풀이를 보이고 떠날 때 기록을 남긴다(FR-6.1).
   * 한때 이 버튼이 그 판을 «끝까지 풀지 않은 판이라 기록은 남지 않아요» 화면으로 보내 기록을 버렸다.
   */
  function exitToReview(): void {
    if (everyQuestionAnswered()) {
      el.dialog.hidden = true;
      dialogOpener = null;
      // 확인창 뒤에서 시간이 끝났어도 피드백으로 돌아가지 않는다 — goNext 가 시트를 접고 화면을 옮긴다
      feedbackWaitingForDialogClose = false;
      goNext();
      return;
    }
    const abandoned = abandonRound();
    if (abandoned && abandoned.getAnswers().length > 0) onReview(abandoned);
    else onExit();
  }

  el.exitButton.addEventListener('click', openExitDialog);
  el.dialogCancel.addEventListener('click', closeExitDialog);
  el.dialogConfirm.addEventListener('click', confirmExit);
  el.dialogReview.addEventListener('click', exitToReview);
  el.nextButton.addEventListener('click', goNext);

  document.addEventListener('keydown', (event) => {
    // **누르고 있는 키의 자동 반복은 받지 않는다** (FR-4.4). 답을 낸 Enter·Space를 떼지
    // 않고 있으면 반복 keydown이 곧바로 포커스가 간 「다음 문제」를 눌러, 해설을 읽기도
    // 전에 다음 문항으로 넘어갈 수 있다. 숫자키도 같다. 기본 동작까지 막는다 — 버튼에
    // 포커스가 있으면 브라우저가 반복마다 그 버튼을 누르기 때문이다. 판이 도는 퀴즈
    // 화면의 대화상자 안에서도 같다 — 「나가기」를 Enter로 연 채 누르고 있으면 반복이
    // 곧바로 「계속 풀기」를 눌러 확인창을 닫아 버린다.
    if (
      event.repeat
      && session
      && !el.screen.hidden
      && (NEXT_KEYS.includes(event.key) || CHOICE_KEYS.includes(event.key))
    ) {
      event.preventDefault();
      return;
    }

    // 다이얼로그가 열려 있으면 그 안에서만 움직인다
    if (!el.dialog.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeExitDialog();
      } else if (event.key === 'Tab') {
        trapFocus(el.dialog, event);
      }
      return;
    }

    // 조작법 대화상자가 열려 있으면 게임 입력을 받지 않는다.
    // 여기서 멈추지 않으면 대화상자를 읽는 중에 숫자키로 답이 제출된다.
    if (arena.handleDialogKey(event)) return;

    if (el.screen.hidden || !session) return;

    // 캐릭터 조작 안내에는 «다음 문제»가 Space/Enter로 된다고 적어 두었으므로,
    // 포커스가 버튼에서 벗어나 있어도 그 말이 참이어야 한다.
    // 어떤 버튼에든 포커스가 있으면 건드리지 않는다 — 그건 브라우저가 알아서 누른다.
    // Space는 preventDefault가 없으면 화면이 한 판 스크롤된다.
    if (
      arena.isEnabled()
      && NEXT_KEYS.includes(event.key)
      && !el.feedback.hidden
      && !document.activeElement?.closest('button')
    ) {
      event.preventDefault();
      goNext();
      return;
    }

    const index = CHOICE_KEYS.indexOf(event.key);
    // Ctrl+2(탭 바꾸기) 같은 단축키는 답이 아니다 — 걷기 키처럼 브라우저 몫으로 둔다
    const shortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (index !== -1 && !shortcut && index < session.currentQuestion().choices.length) {
      event.preventDefault();
      selectChoice(index);
      return;
    }

    // 다른 화면에서는 무대가 아무 키도 가져가지 않는다.
    if (arena.handleKey(event)) event.preventDefault();
  });

  /**
   * 이 판의 문항 시간을 화면 곳곳에 적는다 (FR-3.7). HUD 의 남은 시간은 틱이 쓰고,
   * 여기서는 질문 제목의 설명(«문항당 40초»)과 조작법의 시간 규칙을 맞춘다.
   */
  function describeTimeLimit(limitMs: number | null): void {
    el.questionLimit.textContent = timeLimitLabel(limitMs);
    el.timer.classList.toggle('timer--unlimited', limitMs === null);
    el.helpTimeLimit.textContent = limitMs === null ? '시간 제한이 없어요.' : `${timeLimitLabel(limitMs)}예요.`;
    el.helpRuleTimed.hidden = limitMs === null;
    el.helpRuleUntimed.hidden = limitMs !== null;
    el.hintRule.textContent = arenaRuleHint(limitMs);
  }

  return {
    start(newSession, { categoryLabel: label, pinRules = false, saveNote: note, exitNote: exitBody }) {
      session = newSession;
      categoryLabel = label;
      saveNote = note ?? null;
      exitNote = exitBody ?? null;
      el.saveNote.hidden = true;
      renderExitBody();
      el.dialog.hidden = true;
      dialogOpener = null;
      timer = createQuestionTimer({ limitMs: newSession.timeLimitMs });
      describeTimeLimit(newSession.timeLimitMs);
      // 처음 몇 판은 규칙 줄을 짧은 화면에서도 남긴다. 접는 것은 CSS 가 이 표시를 보고 정한다 (U01)
      el.hint.dataset.pinned = String(pinRules);
      arena.setEnabled(true);
      renderQuestion();
    },

    setCharacter(id) {
      arena.setCharacter(id);
    },

    resumeAfterDialog() {
      if (el.feedback.hidden || !feedbackWaitingForDialogClose || anyDialogOpen()) return false;
      feedbackWaitingForDialogClose = false;
      revealFeedback();
      return true;
    },

    hide() {
      arena.setEnabled(false);
      if (!session && el.feedback.hidden && el.dialog.hidden) return;
      session = null;
      stopTicking();
      hideFeedback();
      // 닫기만 한다. `closeExitDialog` 는 열기 전 자리로 포커스를 돌려주는데,
      // 화면을 떠나는 중이라 그 자리는 이미 숨겨져 있다
      el.dialog.hidden = true;
      dialogOpener = null;
      arena.closeDialog();
    },
  };
}

/**
 * 인페이지 대화상자가 하나라도 열려 있는가. 이 화면의 나가기·조작법만이 아니라 앱 바의 설정도
 * 센다 — 열려 있으면 시간 초과가 포커스를 가져가지 않는다 (CLAUDE.md «모달 금지»).
 */
function anyDialogOpen(): boolean {
  return document.querySelector('.dialog-backdrop:not([hidden])') !== null;
}
