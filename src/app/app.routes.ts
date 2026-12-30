import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';
import { Sesion } from './core/sesion';
import { avisarSiHayCambios } from './ui/transiciones';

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
      { path: 'labores/nueva', loadComponent: editarLabor, canDeactivate: [avisarSiHayCambios] },
      { path: 'labores/:id', loadComponent: editarLabor, canDeactivate: [avisarSiHayCambios] },
      { path: 'tareas', loadComponent: () => import('./tareas/tareas').then((m) => m.Tareas) },
      { path: 'tareas/nueva', loadComponent: editarTarea, canDeactivate: [avisarSiHayCambios] },
      { path: 'tareas/:id', loadComponent: editarTarea, canDeactivate: [avisarSiHayCambios] },
      { path: 'tiempo', loadComponent: () => import('./tiempo/tiempo').then((m) => m.Tiempo) },
      {
        path: 'tiempo/avisos',
        canDeactivate: [avisarSiHayCambios],
        loadComponent: () => import('./tiempo/avisos').then((m) => m.Avisos),
      },
      { path: 'plano', loadComponent: () => import('./plano/plano').then((m) => m.Plano) },
      {
        path: 'plano/contorno',
        loadComponent: () => import('./plano/contorno').then((m) => m.Contorno),
      },
      { path: 'zonas/nueva', loadComponent: fichaZona, canDeactivate: [avisarSiHayCambios] },
      { path: 'zonas/:id', loadComponent: fichaZona, canDeactivate: [avisarSiHayCambios] },
      { path: 'cuenta', loadComponent: () => import('./cuenta/cuenta').then((m) => m.Cuenta) },
    ],
  },
  { path: '**', redirectTo: '' },
];
