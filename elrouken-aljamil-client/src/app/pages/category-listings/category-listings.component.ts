import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgFor, NgIf, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { MenuService, Category } from '../../services/menu.service';
import { forkJoin } from 'rxjs';

interface SearchItem {
  id: number;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  city: string;
  thumbnailUrl: string | null;
  sellerName: string;
  publishedAt: string;
}

@Component({
  selector: 'app-category-listings',
  imports: [RouterLink, NgFor, NgIf, DecimalPipe],
  templateUrl: './category-listings.component.html',
  styleUrl: './category-listings.component.scss'
})
export class CategoryListingsComponent implements OnInit {
  private readonly apiUrl = 'http://localhost:5000/api';

  menuSlug = '';
  categorySlug = '';
  subSlug = '';
  breadcrumbParts: string[] = [];

  results: SearchItem[] = [];
  total = 0;
  page = 1;
  totalPages = 0;
  isLoading = false;

  // Paramètres résolus pour la recherche
  private searchCategory = '';
  private searchQuery = '';

  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    private menuService: MenuService
  ) {}

  ngOnInit() {
    this.route.params.subscribe(params => {
      this.menuSlug = params['menu'] || '';
      this.categorySlug = params['category'] || '';
      this.subSlug = params['sub'] || '';
      this.page = 1;
      this.resolveAndLoad();
    });
  }

  private resolveAndLoad() {
    // Charger tous les menus pour trouver le bon menuId
    this.menuService.getMenus().subscribe(menus => {
      const menu = menus.find(m => m.slug === this.menuSlug);
      if (!menu) {
        // Menu inconnu : recherche textuelle brute
        this.searchCategory = '';
        this.searchQuery = this.categorySlug || this.menuSlug;
        this.breadcrumbParts = [this.menuSlug, this.categorySlug].filter(Boolean).map(s => s.replace(/-/g, ' '));
        this.load();
        return;
      }

      this.menuService.getCategoriesByMenu(menu.id).subscribe(categories => {
        const roots = categories.filter(c => !c.parentCategoryId);
        roots.forEach(r => r.subCategories = categories.filter(c => c.parentCategoryId === r.id));

        if (!this.categorySlug) {
          // Clic sur le menu parent (ex: "immobilier") → affiche tout
          this.searchCategory = '';
          this.searchQuery = '';
          this.breadcrumbParts = [menu.name];
        } else {
          const allCats = categories;

          if (this.subSlug) {
            // Route /:menu/:category/:sub → ex: /immobilier/location/appartement
            // Chercher la sous-catégorie dont le slug = category/sub ou sub seul
            const composedSlug = `${this.categorySlug}/${this.subSlug}`;
            const matched = allCats.find(c => c.slug === composedSlug || c.slug === this.subSlug);
            const parent = matched?.parentCategoryId
              ? allCats.find(c => c.id === matched.parentCategoryId)
              : allCats.find(c => c.slug === this.categorySlug);

            this.searchCategory = parent?.name || this.categorySlug.replace(/-/g, ' ');
            this.searchQuery = matched?.name || this.subSlug.replace(/-/g, ' ');
            this.breadcrumbParts = [menu.name, parent?.name || this.categorySlug, matched?.name || this.subSlug].filter(Boolean);
          } else {
            // Route /:menu/:category → ex: /immobilier/ventes ou /immobilier/location
            const matched = allCats.find(c => c.slug === this.categorySlug);

            if (matched) {
              if (matched.parentCategoryId) {
                // Sous-catégorie directe (ex: appartement sous ventes)
                const parent = allCats.find(c => c.id === matched.parentCategoryId);
                this.searchCategory = parent?.name || matched.name;
                this.searchQuery = matched.name;
                this.breadcrumbParts = [menu.name, parent?.name || '', matched.name].filter(Boolean);
              } else {
                // Catégorie racine (ex: "Ventes immobilières", "Locations")
                this.searchCategory = matched.name;
                this.searchQuery = '';
                this.breadcrumbParts = [menu.name, matched.name];
              }
            } else {
              this.searchCategory = '';
              this.searchQuery = this.categorySlug.replace(/-/g, ' ');
              this.breadcrumbParts = [menu.name, this.categorySlug.replace(/-/g, ' ')];
            }
          }
        }

        this.load();
      });
    });
  }

  load() {
    this.isLoading = true;
    const params: any = { page: this.page, pageSize: 20 };
    if (this.searchCategory) params['category'] = this.searchCategory;
    if (this.searchQuery) params['query'] = this.searchQuery;

    this.http.get<any>(`${this.apiUrl}/search`, { params }).subscribe({
      next: (res) => {
        this.results = res.items || [];
        this.total = res.totalCount || 0;
        this.totalPages = res.totalPages || 0;
        this.isLoading = false;
      },
      error: () => { this.isLoading = false; }
    });
  }

  get breadcrumb(): string {
    return this.breadcrumbParts.join(' › ');
  }

  goPage(p: number) {
    this.page = p;
    this.load();
  }
}
