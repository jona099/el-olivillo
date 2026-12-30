import { type Signal, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';
import { Observable, of, switchMap } from 'rxjs';
import type { BdLocal } from './bd-local';
import { Sesion } from './sesion';

/** Consulta a la base local que se actualiza sola cuando cambian los datos. */
export function enVivo<T, V>(consulta: (bd: BdLocal) => Promise<T>, inicial: V): Signal<T | V> {
  return toSignal(
    toObservable(inject(Sesion).bd).pipe(
      switchMap((bd) =>
        bd
          ? new Observable<T>((o) => {
              const s = liveQuery(() => consulta(bd)).subscribe({
                next: (v) => o.next(v),
                error: (e) => o.error(e),
              });
              return () => s.unsubscribe();
            })
          : of(inicial),
      ),
    ),
    { initialValue: inicial },
  );
}
