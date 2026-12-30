import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';
import { Sesion } from './core/sesion';

const conSesion = () => !!inject(Sesion).usuario() || inject(Router).parseUrl('/entrar');
const sinSesion = () => !inject(Sesion).usuario() || inject(Router).parseUrl('/');
const editarLabor = () => import('./labores/editar-labor').then((m) => m.EditarLabor);
const editarTarea = () => import('./tareas/editar-tarea').then((m) => m.EditarTarea);
const fichaZona = () => import('./zonas/ficha-zona').then((m) => m.FichaZona);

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
      { path: 'tareas', loadComponent: () => import('./tareas/tareas').then((m) => m.Tareas) },
      { path: 'tareas/nueva', loadComponent: editarTarea },
      { path: 'tareas/:id', loadComponent: editarTarea },
      { path: 'tiempo', loadComponent: () => import('./tiempo/tiempo').then((m) => m.Tiempo) },
      {
        path: 'tiempo/avisos',
        loadComponent: () => import('./tiempo/avisos').then((m) => m.Avisos),
      },
      { path: 'plano', loadComponent: () => import('./plano/plano').then((m) => m.Plano) },
      {
        path: 'plano/contorno',
        loadComponent: () => import('./plano/contorno').then((m) => m.Contorno),
      },
      { path: 'zonas/nueva', loadComponent: fichaZona },
      { path: 'zonas/:id', loadComponent: fichaZona },
      { path: 'cuenta', loadComponent: () => import('./cuenta/cuenta').then((m) => m.Cuenta) },
    ],
  },
  { path: '**', redirectTo: '' },
];
