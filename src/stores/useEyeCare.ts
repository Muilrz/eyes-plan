import { create } from 'zustand';
import { newData } from '../config/medications';
import { type Data } from '../domain/model';
import { readData, STORAGE_KEY, writeData } from '../services/storageService';

const initial = { data: newData(), storageError: '' };
try {
  initial.data = readData(localStorage);
} catch {
  initial.storageError = '无法读取本地数据。可导入备份恢复，或清除后重新开始。';
}

type Store = typeof initial & {
  commit: (change: (data: Data) => Data) => Promise<void>;
  replace: (data: Data) => Promise<void>;
};

function exclusive(work: () => void) {
  return navigator.locks?.request(STORAGE_KEY, work) ?? Promise.resolve().then(work);
}

export const useEyeCare = create<Store>((set) => ({
  ...initial,
  commit: (change) => exclusive(() => {
    const data = change(readData(localStorage));
    writeData(localStorage, data);
    set({ data, storageError: '' });
  }),
  replace: (data) => exclusive(() => {
    writeData(localStorage, data);
    set({ data, storageError: '' });
  }),
}));

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  try {
    useEyeCare.setState({ data: readData(localStorage), storageError: '' });
  } catch {
    useEyeCare.setState({ storageError: '无法同步本地数据。请检查浏览器存储。' });
  }
});

