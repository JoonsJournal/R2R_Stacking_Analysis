// S7-192 §2-2: the field cards are laid out as the plates by default — a check of the old form turns them off in its page
// (this browser's switches, as 설정 › 지역과 언어 › '현장 카드를 판 대로'), so both forms keep being checked.
exports.plateOff = (target) => target.addInitScript(() => { for (const c of ['sway', 'turn', 'shake', 'radius', 'settle']) { try { localStorage.setItem(`anda.baro.cardPlate.${c}`, '0'); } catch { /* */ } } });
