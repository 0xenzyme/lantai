import { announce } from './view';

export function wireTimelineShare(root: ParentNode, signal: AbortSignal, getUrl: () => string): void {
  const button = root.querySelector<HTMLButtonElement>('[data-timeline-copy]')!;
  const dialog = root.querySelector<HTMLDialogElement>('.lt-timeline-share-dialog')!;
  const input = dialog.querySelector('input')!;
  let reset: number | undefined;
  button.disabled = false;
  signal.addEventListener('abort', () => window.clearTimeout(reset), { once: true });
  button.addEventListener(
    'click',
    async () => {
      const url = getUrl();
      window.clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        if (signal.aborted) return;
        button.textContent = '复制链接';
        input.value = url;
        dialog.showModal();
        input.focus();
        input.select();
        return;
      }
      if (signal.aborted) return;
      button.textContent = '复制成功';
      announce('年表链接已复制');
      reset = window.setTimeout(() => (button.textContent = '复制链接'), 2000);
    },
    { signal },
  );
}
