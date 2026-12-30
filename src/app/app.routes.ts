import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';
import { Sesion } from './core/sesion';

const conSesion = () => !!inject(Sesion).usuario() || inject(Router).parseUrl('/entrar');
const sinSesion = () => !inject(Sesion).usuario() || inject(Router).parseUrl('/');
const editarLabor = () => import('./labores/editar-labor').then((m) => m.EditarLabor);

export const routes: Routes = [
  {
    path: 'entrar',
    canActivate: [sinSesion],
    loadComponent: () => import('./acceso/acceso').then((m) => m.Acceso),
  },
  {
    path: '',
    canActivate: [conSesion],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./labores/labores').then((m) => m.Labores),
      },
      { path: 'labores/nueva', loadComponent: editarLabor },
      { path: 'labores/:id', loadComponent: editarLabor },
      { path: 'cuenta', loadComponent: () => import('./cuenta/cuenta').then((m) => m.Cuenta) },
    ],
  },
  { path: '**', redirectTo: '' },
];
