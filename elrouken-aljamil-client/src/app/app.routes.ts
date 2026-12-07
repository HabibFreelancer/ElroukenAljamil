import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';
import { DeposerAnnonceComponent } from './pages/deposer-annonce/deposer-annonce.component';
import { DepositSuccessComponent } from './pages/deposit-success/deposit-success.component';
import { MyAnnoncesComponent } from './pages/my-annonces/my-annonces.component';
import { AnnonceDetailComponent } from './pages/annonce-detail/annonce-detail.component';
import { AuthComponent } from './pages/auth/auth.component';
import { AdminComponent } from './pages/admin/admin.component';
import { MenuManagementComponent } from './pages/admin/menu-management/menu-management.component';
import { CategoryManagementComponent } from './pages/admin/category-management/category-management.component';
import { AdtypeManagementComponent } from './pages/admin/adtype-management/adtype-management.component';
import { WorkflowManagementComponent } from './pages/admin/workflow-management/workflow-management.component';
import { FeedbackManagementComponent } from './pages/admin/feedback-management/feedback-management.component';
import { CategoryListingsComponent } from './pages/category-listings/category-listings.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'deposer', component: DeposerAnnonceComponent },
  { path: 'deposit-success', component: DepositSuccessComponent },
  { path: 'mes-annonces', component: MyAnnoncesComponent },
  { path: 'annonce/:id', component: AnnonceDetailComponent },
  { path: 'auth', component: AuthComponent },
  { path: 'login', component: AuthComponent },
  {
    path: 'admin',
    component: AdminComponent,
    children: [
      { path: '', redirectTo: 'menus', pathMatch: 'full' },
      { path: 'menus', component: MenuManagementComponent },
      { path: 'categories', component: CategoryManagementComponent },
      { path: 'adtypes', component: AdtypeManagementComponent },
      { path: 'workflows', component: WorkflowManagementComponent },
      { path: 'feedbacks', component: FeedbackManagementComponent },
    ]
  },
  // Routes catégories menu navbar (1, 2 ou 3 segments)
  { path: ':menu', component: CategoryListingsComponent },
  { path: ':menu/:category', component: CategoryListingsComponent },
  { path: ':menu/:category/:sub', component: CategoryListingsComponent },
];
