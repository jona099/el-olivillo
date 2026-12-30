import { Injectable, computed, inject } from '@angular/core';
import { enVivo } from './en-vivo';
import { Sesion } from './sesion';

/** Parcela en uso y lo que puede hacer en ella el usuario. De momento solo hay una. */
@Injectable({ providedIn: 'root' })
export class ParcelaActiva {
  private readonly sesion = inject(Sesion);
  private readonly miembros = enVivo((bd) => bd.miembros.toArray(), []);
  private readonly perfiles = enVivo((bd) => bd.perfiles.toArray(), []);

  readonly parcela = enVivo((bd) => bd.parcelas.orderBy('id').first(), undefined);
  readonly puedeEditar = computed(() => {
    const id = this.parcela()?.id;
    const yo = this.sesion.usuario()?.id;
    const rol = this.miembros().find((m) => m.parcela_id === id && m.usuario_id === yo)?.rol;
    return rol === 'propietario' || rol === 'colaborador';
  });

  nombreDe(usuarioId: string | null | undefined): string {
    const id = usuarioId === undefined ? this.sesion.usuario()?.id : usuarioId;
    return this.perfiles().find((p) => p.id === id)?.nombre ?? '';
  }
}
