// Data-free display model for private DEV review. No links, provider calls,
// participant records, balance values, or award functions are supported here.
const PREVIEW_MODE = 'dev-display-only';
const createCard = (id, title, state, description, pointsPolicy) => Object.freeze({
  id, title, state, description, pointsPolicy, canOpen: false, canAward: false,
});

export function buildAdFormatCards(options = {}) {
  if (options?.mode !== PREVIEW_MODE) return Object.freeze([]);
  const hasVerifiedOfferwallSurveys = options?.hasVerifiedOfferwallSurveys === true;
  return Object.freeze([
    createCard('survey', '설문 참여',
      hasVerifiedOfferwallSurveys ? 'use-existing-offerwall' : 'partner-approval-required',
      hasVerifiedOfferwallSurveys
        ? '기존 오퍼월의 설문을 사용합니다. 별도 설문 제공처는 중복으로 추가하지 않습니다.'
        : '모바일 웹 설문 제공과 정산 조건을 확인 중입니다.',
      'no-points-in-preview'),
    createCard('rewarded-video', '동영상 광고 참여', 'partner-approval-required',
      '모바일 웹용 보상형 동영상 광고를 확인 중입니다.',
      'no-points-in-preview'),
    createCard('native', '스폰서 광고', 'display-only',
      '광고임을 표시하는 일반 광고입니다. 포인트는 적립되지 않습니다.',
      'never-awards-points'),
  ]);
}
