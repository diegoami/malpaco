/** Visible storage failures on Android; the game stays playable and the last good record is kept. */
let notice: HTMLElement | null = null;

export function showStorageNotice(message: string): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (!notice || !notice.isConnected) {
    notice = document.createElement('p');
    notice.id = 'native-storage-message';
    notice.setAttribute('role', 'alert');
    notice.className = 'native-storage-message';
    document.body.append(notice);
  }
  notice.textContent = message;
}
