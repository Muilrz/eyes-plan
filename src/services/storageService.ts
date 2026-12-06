import { newData } from '../config/medications';
import { dataSchema, type Data } from '../domain/model';

export const STORAGE_KEY = 'eyecare.data.v1';

export function parseBackup(source: string): Data {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error('无法读取 JSON，请选择 EyeCare 导出的备份。');
  }
  const result = dataSchema.safeParse(parsed);
  if (!result.success) throw new Error('备份格式或内容无效，请选择完整的 EyeCare 备份。');
  return result.data;
}

export function readData(storage: Pick<Storage, 'getItem'>): Data {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null ? newData() : parseBackup(raw);
}

export function writeData(storage: Pick<Storage, 'setItem'>, data: Data) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new Error('无法保存本地数据。请检查浏览器存储权限或空间，并尝试缩小药品照片。');
  }
}

export function exportBackup(data: Data) {
  return JSON.stringify(data, null, 2);
}

export async function readPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('请选择一张图片。');
  if (file.size > 25_000_000) throw new Error('请选择小于 25 MB 的图片。');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 650 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前浏览器无法处理这张图片。');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    throw new Error('这张照片无法读取，请使用 JPEG、PNG 或 WebP。');
  } finally {
    URL.revokeObjectURL(url);
  }
}

