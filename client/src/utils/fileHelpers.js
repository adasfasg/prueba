const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

export function isImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const cleanPath = url.split('?')[0].split('#')[0].toLowerCase();
  const dotIdx = cleanPath.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return IMAGE_EXTENSIONS.has(cleanPath.slice(dotIdx));
}
