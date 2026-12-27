import { useEffect, useEffectEvent } from 'react';
import { createPortal } from 'react-dom';
import { printCss } from '@/lib/print-css';
import type { ListPrintProps } from './ListPrint';

/** Prints the list as soon as it is there. */
export function ListPrint({ list, onDone }: ListPrintProps) {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    // Phones return from print() before the page was read, so the event tells when it is over.
    const finish = () => done();
    window.addEventListener('afterprint', finish);
    window.print();
    return () => window.removeEventListener('afterprint', finish);
  }, []);
  return createPortal(
    <div id="print" aria-hidden>
      <style>{printCss}</style>
      <h1>{list.title}</h1>
      {list.groups.map(({ name, items }) => (
        <section key={name}>
          <h3>{name}</h3>
          <table className={list.isChecklist ? 'list' : 'plan'}>
            <tbody>
              {items.map(({ label, text, amount }, index) => (
                <tr key={index}>
                  <td>{list.isChecklist ? <span className="box" /> : label}</td>
                  <td>{text}</td>
                  <td>{amount}</td>
                </tr>
              ))}
              {items.length === 0 ? (
                // Room to write something by hand.
                <tr>
                  <td colSpan={3} className="blank" />
                </tr>
              ) : null}
            </tbody>
          </table>
        </section>
      ))}
    </div>,
    document.body,
  );
}
