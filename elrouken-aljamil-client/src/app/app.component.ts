import { Component, isDevMode } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { NavbarComponent } from './components/navbar/navbar.component';
import { NgIf } from '@angular/common';
import { filter } from 'rxjs/operators';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, NgIf],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  showMainLayout = true;

  constructor(private router: Router, private authService: AuthService) {
    if (isDevMode()) this.authService.seedDevUser();

    const url = window.location.pathname;
    this.showMainLayout = !url.startsWith('/deposer') && !url.startsWith('/admin');

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.showMainLayout = !event.url.startsWith('/deposer') && !event.url.startsWith('/admin');
    });
  }
}
