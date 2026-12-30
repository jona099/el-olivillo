import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SwPush } from '@angular/service-worker';
import { VAPID_PUBLICA } from '../core/entorno';
import { SUPABASE } from '../core/supabase';

/** Alta y baja de este móvil en los avisos. */
@Injectable({ providedIn: 'root' })
export class AvisosMovil {
  private readonly push = inject(SwPush);
  private readonly supabase = inject(SUPABASE);

  private readonly suscripcion = toSignal(this.push.subscription, { initialValue: null });
  private readonly permiso = signal(
    typeof Notification === 'undefined' ? 'denied' : Notification.permission,
  );
  readonly disponible = this.push.isEnabled && typeof Notification !== 'undefined';
  readonly bloqueado = computed(() => this.permiso() === 'denied');
  readonly activo = computed(() => !!this.suscripcion());

  /** Devuelve un mensaje de error, o null si ha ido bien. */
  async activar(): Promise<string | null> {
    let s: PushSubscription;
    try {
      s = await this.push.requestSubscription({ serverPublicKey: VAPID_PUBLICA });
    } catch {
      this.permiso.set(Notification.permission);
      return this.bloqueado()
        ? 'El móvil tiene bloqueados los avisos de esta app. Actívalos en sus ajustes.'
        : 'No se han podido activar. Comprueba la cobertura e inténtalo de nuevo.';
    }
    this.permiso.set(Notification.permission);
    const { endpoint, keys } = s.toJSON();
    const { error } = await this.supabase
      .from('push_suscripciones')
      .upsert(
        { endpoint, p256dh: keys?.['p256dh'], auth: keys?.['auth'] },
        { onConflict: 'endpoint' },
      );
    if (!error) return null;
    // Si el servidor no lo sabe, que tampoco parezca activado aquí.
    await this.push.unsubscribe().catch(() => undefined);
    return 'No se han podido activar. Comprueba la cobertura e inténtalo de nuevo.';
  }

  /** También al cerrar sesión, para que no lleguen avisos de quien ya no usa este móvil. */
  async desactivar(): Promise<void> {
    const endpoint = this.suscripcion()?.endpoint;
    if (!endpoint) return;
    await this.push.unsubscribe().catch(() => undefined);
    await this.supabase.from('push_suscripciones').delete().eq('endpoint', endpoint);
  }

  async probar(): Promise<string | null> {
    const { error } = await this.supabase.rpc('probar_aviso');
    if (!error) return null;
    // P0001: mensajes escritos por nosotros en la base de datos.
    return error.code === 'P0001' ? `${error.message}.` : 'No se ha podido pedir el aviso.';
  }
}
