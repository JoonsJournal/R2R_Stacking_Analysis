// 8단계 §2-2: 파일 불러오기 — the 2판 frame's modal: drop · [파일 고르기…] · [폴더 고르기…] → the files read (file · kind · size) →
// where it goes (this data set / a new one) → [로드 시작] → the same progress as the DB modal's step 3 (one part — LoadModal), going
// on when the modal closes (the status line's one list). The file's site (country · time zone) is the next pass.
import { MemoryRouter } from 'react-router-dom';
import { setApiDataset } from '../api';
import { FileLoad } from '../views/FileLoad';
import { LoadModal } from '../views/LoadModal';

export function FileModal({ root }: { root: string | null }) {
  setApiDataset(root); // (the old part reads the data set the frame shows — '지금 보는 데이터셋에 추가')
  return (
    <div data-testid="filem" style={{ minWidth: 760, maxWidth: 1100 }}>
      <MemoryRouter initialEntries={[`/data${root ? `?dataset=${encodeURIComponent(root)}` : ''}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <FileLoad />
        <LoadModal />
      </MemoryRouter>
    </div>);
}
