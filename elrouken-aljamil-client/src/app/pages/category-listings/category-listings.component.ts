import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgFor, NgIf, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';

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
  breadcrumb = '';

  results: SearchItem[] = [];
  total = 0;
  page = 1;
  totalPages = 0;
  isLoading = false;

  constructor(private route: ActivatedRoute, private http: HttpClient) {}

  ngOnInit() {
    this.route.params.subscribe(params => {
      this.menuSlug = params['menu'] || '';
      this.categorySlug = params['category'] || '';
      this.subSlug = params['sub'] || '';
      this.breadcrumb = [this.menuSlug, this.categorySlug, this.subSlug]
        .filter(Boolean)
        .map(s => s.replace(/-/g, ' '))
        .join(' › ');
      this.page = 1;
      this.load();
    });
  }

  load() {
    this.isLoading = true;
    const query = this.subSlug || this.categorySlug || this.menuSlug;
    const params: any = { query, page: this.page, pageSize: 20 };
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

  goPage(p: number) {
    this.page = p;
    this.load();
  }
}
