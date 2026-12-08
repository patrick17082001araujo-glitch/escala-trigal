export function downloadBytes(filename: string, bytes: Uint8Array, type: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function fileToPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 320;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) return '';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export async function dayCard(lines: string[], title: string): Promise<Blob> {
  const width = 1080;
  const height = Math.max(1400, 420 + lines.length * 78);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return new Blob();
  context.fillStyle = '#FBF6EF';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#3E2418';
  context.fillRect(0, 0, width, 180);
  context.fillStyle = '#F6D48A';
  context.font = '700 42px "Atkinson Hyperlegible", sans-serif';
  context.fillText('Trigal Padaria', 56, 78);
  context.fillStyle = '#FFFCF8';
  context.font = '700 36px "Atkinson Hyperlegible", sans-serif';
  context.fillText('Sapiranga/RS', 56, 132);
  context.fillStyle = '#2C1810';
  context.font = '700 40px Fraunces, Georgia, serif';
  context.fillText(title, 56, 250);
  let y = 320;
  const paint = (value: string, heading: boolean) => {
    context.fillStyle = heading ? '#9C341F' : '#2C1810';
    context.font = heading
      ? '700 34px "Atkinson Hyperlegible", sans-serif'
      : '700 32px "Atkinson Hyperlegible", sans-serif';
    const max = width - 112;
    const words = value.split(' ');
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (context.measureText(next).width > max && current) {
        context.fillText(current, 56, y);
        y += 46;
        current = word;
      } else current = next;
    }
    if (current) {
      context.fillText(current, 56, y);
      y += heading ? 58 : 50;
    }
  };
  for (const line of lines) {
    const heading = line === line.toUpperCase() && line.length > 0 && line.length < 12;
    paint(line, heading);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ?? new Blob();
}
