const IMG_TAG_REGEX = /\s*\[img:((?:https?:\/\/|data:image\/)[^\]]+)\]\s*/i;

export function parseGameTheme(rawTheme: string): { title: string; imageUrl: string | null } {
  const match = rawTheme.match(IMG_TAG_REGEX);
  if (!match) {
    return { title: rawTheme.trim(), imageUrl: null };
  }
  const imageUrl = match[1].trim();
  const title = rawTheme.replace(IMG_TAG_REGEX, ' ').replace(/\s+/g, ' ').trim();
  return { title, imageUrl: imageUrl || null };
}

export function encodeGameTheme(title: string, imageUrl: string): string {
  const cleanTitle = title.trim();
  const cleanUrl = imageUrl.trim();
  if (!cleanUrl) return cleanTitle;
  return `${cleanTitle} [img:${cleanUrl}]`;
}

export function compressImageFile(file: File, maxWidth = 800, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Выберите файл изображения (JPG, PNG или WebP)'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Не удалось загрузить изображение'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Ошибка обработки изображения'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
