import { ArrowRight, Droplets } from 'lucide-react';
import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import type { Data, MedId } from '../domain/model';

export type RunAction = (action: () => Promise<void>, message?: string) => Promise<boolean>;
export const ActionError = createContext<{ text: string } | undefined>(undefined);

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const error = useContext(ActionError);
  const startingError = useRef(error);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="modal" aria-labelledby={id} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <h2 id={id}>{title}</h2>
    {children}
    {error && error !== startingError.current && <p className="alert" role="alert">{error.text}</p>}
  </dialog>;
}

export function Photo({ data, id }: { data: Data; id: MedId }) {
  const photo = data.photos[String(id) as keyof Data['photos']];
  return <span className="med-photo">
    {photo ? <img src={photo} alt={id + '号药实物照片'} /> : <Droplets size={28} aria-hidden="true" />}
  </span>;
}

export function SectionHead({ title, link, linkText }: { title: string; link?: string; linkText?: string }) {
  return <div className="section-head"><h2>{title}</h2>
    {link && <a className="text-link" href={link}>{linkText}<ArrowRight size={16} /></a>}
  </div>;
}

export function CheckTag({ children, tone = '' }: { children: ReactNode; tone?: 'ok' | 'warn' | 'quiet' | '' }) {
  return <span className={'tag ' + tone}>{children}</span>;
}

