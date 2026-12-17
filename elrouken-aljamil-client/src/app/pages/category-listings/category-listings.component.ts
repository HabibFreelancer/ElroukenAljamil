import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgFor, NgIf, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { MenuService, Category } from '../../services/menu.service';
import { switchMap, of } from 'rxjs';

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
  private searchCondition = '';
  private searchBrand = '';

  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    private menuService: MenuService
  ) {}

  ngOnInit() {
    this.route.params.pipe(
      switchMap(params => {
        this.menuSlug = params['menu'] || '';
        this.categorySlug = params['category'] || '';
        this.subSlug = params['sub'] || '';
        this.page = 1;
        this.results = [];
        this.searchCondition = '';
        this.searchBrand = '';
        return this.menuService.getMenus();
      }),
      switchMap(menus => {
        const menu = menus.find((m: any) => m.slug === this.menuSlug);
        if (!menu) return of({ menu: null, categories: [] as Category[] });
        return this.menuService.getCategoriesByMenu(menu.id).pipe(
          switchMap(cats => of({ menu, categories: cats }))
        );
      })
    ).subscribe(({ menu, categories }) => {
      this.resolveParams(menu, categories);
      this.load();
    });
  }

  // Mapping slug navbar → paramètres ES pour les catégories sans équivalent direct
  private readonly slugMapping: { [slug: string]: { category: string; query?: string; condition?: string; brand?: string } } = {
    'neuf':             { category: 'Ventes immobilières', condition: 'neuf' },
    'neuf/appartement': { category: 'Ventes immobilières', condition: 'neuf', query: 'Appartement' },
    'neuf/maison':      { category: 'Ventes immobilières', condition: 'neuf', query: 'Maison' },
    // Téléphones par marque
    'telephones/apple':   { category: 'Téléphones & Objets connectés', brand: 'Apple' },
    'telephones/samsung': { category: 'Téléphones & Objets connectés', brand: 'Samsung' },
    'telephones/huawei':  { category: 'Téléphones & Objets connectés', brand: 'Huawei' },
    'telephones/sony':    { category: 'Téléphones & Objets connectés', brand: 'Sony' },
    'telephones/oneplus': { category: 'Téléphones & Objets connectés', brand: 'One plus' },
    'telephones/google':  { category: 'Téléphones & Objets connectés', brand: 'Google' },
  };

  private resolveParams(menu: any, categories: Category[]) {
    const fullSlug = [this.categorySlug, this.subSlug].filter(Boolean).join('/');
    const mapped = this.slugMapping[fullSlug] ?? this.slugMapping[this.categorySlug];
    if (mapped) {
      this.searchCategory = mapped.category;
      this.searchQuery = mapped.query || '';
      this.searchCondition = mapped.condition || '';
      this.searchBrand = mapped.brand || '';
      const cat = categories.find(c => c.slug === fullSlug || c.slug === this.categorySlug);
      const sub = categories.find(c => c.slug === fullSlug);
      this.breadcrumbParts = [menu?.name, cat?.name, sub?.name].filter(Boolean) as string[];
      return;
    }

    if (!menu) {
      this.searchCategory = '';
      this.searchQuery = this.categorySlug || this.menuSlug;
      this.searchBrand = '';
      this.breadcrumbParts = [this.menuSlug, this.categorySlug].filter(Boolean).map(s => s.replace(/-/g, ' '));
      return;
    }

    if (!this.categorySlug) {
      this.searchCategory = '';
      this.searchQuery = '';
      this.searchBrand = '';
      this.breadcrumbParts = [menu.name];
      return;
    }

    if (this.subSlug) {
      const composedSlug = `${this.categorySlug}/${this.subSlug}`;
      const matched = categories.find(c => c.slug === composedSlug)
        ?? categories.find(c => c.slug === this.subSlug && c.parentCategoryId != null &&
            categories.find(p => p.id === c.parentCategoryId)?.slug === this.categorySlug);
      const parent = matched?.parentCategoryId
        ? categories.find(c => c.id === matched.parentCategoryId)
        : categories.find(c => c.slug === this.categorySlug);
      // searchCategory = nom exact de la sous-catégorie (valeur indexée dans ES)
      this.searchCategory = matched?.name || this.subSlug.replace(/-/g, ' ');
      this.searchQuery = '';
      this.searchBrand = '';
      this.breadcrumbParts = [menu.name, parent?.name || this.categorySlug, matched?.name || this.subSlug].filter(Boolean);
      return;
    }

    const matched = categories.find(c => c.slug === this.categorySlug);
    if (matched) {
      if (matched.parentCategoryId) {
        const parent = categories.find(c => c.id === matched.parentCategoryId);
        // searchCategory = nom exact de la catégorie (valeur indexée dans ES)
        this.searchCategory = matched.name;
        this.searchQuery = '';
        this.searchBrand = '';
        this.breadcrumbParts = [menu.name, parent?.name || '', matched.name].filter(Boolean);
      } else {
        this.searchCategory = matched.name;
        this.searchQuery = '';
        this.searchBrand = '';
        this.breadcrumbParts = [menu.name, matched.name];
      }
    } else {
      this.searchCategory = '';
      this.searchQuery = this.categorySlug.replace(/-/g, ' ');
      this.searchBrand = '';
      this.breadcrumbParts = [menu.name, this.categorySlug.replace(/-/g, ' ')];
    }
  }

  load() {
    this.isLoading = true;
    const params: any = { page: this.page, pageSize: 20 };
    if (this.searchCategory) params['category'] = this.searchCategory;
    if (this.searchQuery) params['query'] = this.searchQuery;
    if (this.searchCondition) params['condition'] = this.searchCondition;
    if (this.searchBrand) params['brand'] = this.searchBrand;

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
