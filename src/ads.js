// 보상형 광고(Rewarded Ad) 자리.
//
// 지금은 "샘플 광고" 화면을 5초 보여준 뒤 보상을 줍니다. 실제 광고를 붙일 때는 showRewardedAd() 안쪽만
// 광고 SDK 호출(예: Google AdSense for Games / Ad Placement API, AdMob 웹 등)로 바꾸면 됩니다.
// 반환값: 광고를 끝까지 봤으면 true, 닫았거나 실패했으면 false.
//
// ※ 클라이언트 코드만으로는 보상을 완벽히 막을 수 없습니다(개발자도구로 우회 가능).
//    실제 서비스에서는 광고 사업자의 서버 검증(SSV) 콜백으로 보상을 확정하세요.

export function showRewardedAd({ seconds = 5, label = '🛟 튜브 5분 받기' } = {}) {
  const root = document.querySelector('#ad');
  const bar = root.querySelector('.bar > i');
  const count = root.querySelector('.count');
  const closeBtn = root.querySelector('.ad-close');
  const claim = root.querySelector('.ad-claim');
  const creative = root.querySelector('.creative');
  root.hidden = false;
  claim.hidden = true; claim.disabled = true; claim.textContent = label;
  closeBtn.hidden = false;
  creative.dataset.state = 'playing';
  bar.style.width = '0%';

  return new Promise((resolve) => {
    const t0 = performance.now();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      root.hidden = true;
      closeBtn.removeEventListener('click', onClose);
      claim.removeEventListener('click', onClaim);
      resolve(ok);
    };
    const onClose = () => finish(false);
    const onClaim = () => finish(true);
    closeBtn.addEventListener('click', onClose);
    claim.addEventListener('click', onClaim);
    let raf = 0;
    const tick = () => {
      const p = Math.min((performance.now() - t0) / (seconds * 1000), 1);
      bar.style.width = (p * 100).toFixed(1) + '%';
      count.textContent = p < 1 ? `${Math.ceil(seconds * (1 - p))}초 후 보상을 받을 수 있어요` : '광고 시청 완료!';
      if (p >= 1) {
        creative.dataset.state = 'done';
        claim.hidden = false; claim.disabled = false;
        closeBtn.hidden = true;
        claim.focus();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}
