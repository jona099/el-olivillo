import { InjectionToken } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_CLAVE, SUPABASE_URL } from './entorno';

export const SUPABASE = new InjectionToken('Cliente de Supabase', {
  providedIn: 'root',
  factory: () => createClient(SUPABASE_URL, SUPABASE_CLAVE),
});
