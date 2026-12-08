// 검토 S7-141 · S7-142 (G7 가-6): a window body's error fence — one window's exception draws '이 창을 그릴 수 없음 · [다시]' in that
// window only (the other windows · the explorer stay); the console gets the window and the error. (12/7: an old part read the
// settings before they were in and the whole app went down.)
import { Component, type ReactNode } from 'react';
import { t } from '../terms';

type P = { name: string; children: ReactNode };
export class WinFence extends Component<P, { err: string | null }> {
  state: { err: string | null } = { err: null };
  static getDerivedStateFromError(e: unknown): { err: string } { return { err: String((e as Error)?.message ?? e) }; }
  componentDidCatch(e: unknown): void { console.error(`[window ${this.props.name}]`, e); }
  render(): ReactNode {
    if (this.state.err == null) return this.props.children;
    return (
      <div className="core-win-fence t-body" role="alert" data-testid="win-fence" data-win={this.props.name} style={{ padding: 16 }}>
        <div style={{ fontWeight: 600 }}>{t('core.win.fence')}</div>
        <div className="t-label" style={{ color: 'var(--text-2)', paddingTop: 4, paddingBottom: 8 }}>{this.state.err.slice(0, 160)}</div>
        <button type="button" className="core-btn t-body" data-testid="win-fence-retry" onClick={() => this.setState({ err: null })}>{t('core.win.retry')}</button>
      </div>);
  }
}
