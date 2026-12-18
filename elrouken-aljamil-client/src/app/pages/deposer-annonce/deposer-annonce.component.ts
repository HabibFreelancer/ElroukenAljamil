import { Component, OnInit, AfterViewChecked, ViewChild, ElementRef, ViewEncapsulation, HostListener } from '@angular/core';
import { NgIf, NgFor, NgStyle, NgClass, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { debounceTime, Subject } from 'rxjs';
import { WorkflowService, Workflow, WorkflowStep, StepField } from '../../services/workflow.service';
import { AuthService } from '../../services/auth.service';
import * as L from 'leaflet';

// Fix Leaflet default icon path issue with bundlers
const iconDefault = L.icon({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41]
});
L.Marker.prototype.options.icon = iconDefault;

@Component({
  selector: 'app-deposer-annonce',
  standalone: true,
  imports: [NgIf, NgFor, NgStyle, NgClass, DecimalPipe, FormsModule, RouterLink],
  templateUrl: './deposer-annonce.component.html',
  styleUrl: './deposer-annonce.component.scss',
  encapsulation: ViewEncapsulation.None
})
export class DeposerAnnonceComponent implements OnInit {
  currentStep = 1;
  suggestedCategories: any[] = [];
  selectedCategoryId: number | null = null;
  selectedMenuId: number | null = null;
  menus: any[] = [];
  showCategoryBrowser = false;
  showAdType = false;
  adTypes: any[] = [];
  browserCategories: any[] = [];
  private searchSubject = new Subject<string>();
  private searchCache: { [key: string]: any[] } = {};
  private apiUrl = 'http://localhost:5000/api';
  categoryError = false;

  annonce = {
    category: '',
    title: '',
    description: '',
    price: null as number | null,
    location: '',
    condition: '',
    adType: 'offre'
  };

  emploiForm = {
    contract: '',
    industry: '',
    job: '',
    experience: '',
    education: '',
    workType: 'temps_plein',
    salary: null as number | null,
    poste: '',
    experienceDesc: '',
    profilVisible: true,
    address: ''
  };

  addressResults: any[] = [];
  selectedAddress = '';
  private addressSubject = new Subject<string>();
  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private mapInitialized = false;
  posteError = false;
  experienceDescError = false;
  photosError = false;
  immatError = '';
  immatSuccess = '';
  immatLoading = false;
  aiGenerating = false;
  phoneFieldFocused = false;

  // Workflow
  workflow: Workflow | null = null;
  workflowSteps: WorkflowStep[] = [];
  formData: { [key: string]: any } = {};
  fieldErrors: { [key: string]: boolean } = {};
  fieldSearchTerms: { [key: string]: string } = {};
  fieldDropdownOpen: { [key: string]: boolean } = {};
  submitted = false;
  submittedAnnonceId: number | null = null;
  submitting = false;
  priceEstimate: any = null;
  priceGaugePosition = 50;
  priceRanges: { min: number; max: number }[] = [];
  showQuitModal = false;
  savingDraft = false;
  showFeedbackModal = false;
  showConditionGuide = false;
  feedbackStep = 1;
  feedbackRating = '';

  contactForm = {
    email: '',
    phone: '',
    hidePhone: false
  };

  constructor(private http: HttpClient, private workflowService: WorkflowService, private authService: AuthService, private router: Router) {}

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    const target = event.target as HTMLElement;
    if (!target.closest('.searchable-select')) {
      this.fieldDropdownOpen = {};
    }
  }

  ngOnInit() {
    // Auth check disabled for now
    // if (!this.authService.isAuthenticated()) {
    //   this.router.navigate(['/auth']);
    //   return;
    // }

    // Restore step from sessionStorage
    const savedStep = sessionStorage.getItem('deposer_step');
    if (savedStep) {
      const step = parseInt(savedStep, 10);
      if (step === 1) {
        this.resetForm();
      } else {
        this.currentStep = step;
        const savedData = sessionStorage.getItem('deposer_data');
        if (savedData) {
          const data = JSON.parse(savedData);
          this.annonce = data.annonce || this.annonce;
          this.emploiForm = data.emploiForm || this.emploiForm;
          this.selectedCategoryId = data.selectedCategoryId || null;
          this.photos = data.photos || [];
          this.contactForm = data.contactForm || this.contactForm;
          this.showAdType = data.showAdType || false;
          this.adTypes = data.adTypes || [];
          this.formData = data.formData || {};
          if (data.workflowId) {
            this.loadWorkflow(data.selectedCategoryId);
          }
        }
      }
    }

    this.searchSubject.pipe(debounceTime(300)).subscribe(query => {
      if (query.length >= 2) {
        if (this.searchCache[query]) {
          this.suggestedCategories = this.searchCache[query];
          if (this.searchCache[query].length === 0) this.openCategoryBrowser();
        } else {
          this.http.get<any[]>(`${this.apiUrl}/listings/suggest-categories?query=${encodeURIComponent(query)}`)
            .subscribe(data => {
              this.searchCache[query] = data;
              this.suggestedCategories = data;
              if (data.length === 0) this.openCategoryBrowser();
            });
        }
      } else {
        this.suggestedCategories = [];
      }
    });

    this.addressSubject.pipe(debounceTime(500)).subscribe(query => {
      if (query.length >= 3) {
        this.http.get<any[]>(`${this.apiUrl}/geocode/search?q=${encodeURIComponent(query)}&limit=5`)
          .subscribe(data => this.addressResults = data);
      } else {
        this.addressResults = [];
      }
    });

    this.initGeolocation();

    // Pre-fill contact form with authenticated user data
    this.contactForm.email = this.authService.getEmail();
    this.contactForm.phone = this.authService.getPhone();
  }

  resetForm() {
    sessionStorage.removeItem('deposer_step');
    sessionStorage.removeItem('deposer_data');
    this.currentStep = 1;
    this.annonce = { category: '', title: '', description: '', price: null, location: '', condition: '', adType: 'offre' };
    this.emploiForm = { contract: '', industry: '', job: '', experience: '', education: '', workType: 'temps_plein', salary: null, poste: '', experienceDesc: '', profilVisible: true, address: '' };
    this.contactForm = { email: this.authService.getEmail(), phone: this.authService.getPhone(), hidePhone: false };
    this.selectedCategoryId = null;
    this.photos = [];
    this.showAdType = false;
    this.adTypes = [];
    this.suggestedCategories = [];
    this.showCategoryBrowser = false;
    this.categoryError = false;
    this.workflow = null;
    this.workflowSteps = [];
    this.formData = {};
    this.fieldErrors = {};
    this.submitted = false;
    this.submittedAnnonceId = null;
  }

  private saveState() {
    sessionStorage.setItem('deposer_step', this.currentStep.toString());
    sessionStorage.setItem('deposer_data', JSON.stringify({
      annonce: this.annonce,
      emploiForm: this.emploiForm,
      selectedCategoryId: this.selectedCategoryId,
      photos: this.photos,
      contactForm: this.contactForm,
      showAdType: this.showAdType,
      adTypes: this.adTypes,
      formData: this.formData,
      workflowId: this.workflow?.id || null
    }));
  }

  private initGeolocation() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(pos => {
        const { latitude, longitude } = pos.coords;
        this.http.get<any>(`${this.apiUrl}/geocode/reverse?lat=${latitude}&lon=${longitude}`)
          .subscribe(data => {
            if (data && data.display_name) {
              this.emploiForm.address = data.display_name;
              this.selectedAddress = data.display_name;
            }
          });
      });
    }
  }

  onTitleChange() {
    this.searchSubject.next(this.annonce.title);
  }

  selectSuggestedCategory(cat: any) {
    this.selectedCategoryId = cat.categoryId;
    this.annonce.category = cat.menuName + ' > ' + cat.categoryName;
    this.categoryError = false;
    this.showCategoryBrowser = false;
    this.checkAdType(cat.categoryName, cat.menuName);
    this.loadWorkflow(cat.categoryId);
  }

  openCategoryBrowser() {
    this.showCategoryBrowser = true;
    this.suggestedCategories = [];
    if (this.menus.length === 0) {
      this.http.get<any[]>(`${this.apiUrl}/menus`).subscribe(data => this.menus = data);
    }
  }

  selectMenu(menu: any) {
    this.selectedMenuId = menu.id;
    this.http.get<any[]>(`${this.apiUrl}/categories/for-deposit/${menu.id}`)
      .subscribe(data => {
        this.browserCategories = data;
      });
  }

  selectBrowserCategory(cat: any) {
    this.selectedCategoryId = cat.id;
    const menu = this.menus.find(m => m.id === cat.menuId);
    this.annonce.category = (menu?.name || '') + ' > ' + cat.name;
    this.showCategoryBrowser = false;
    this.categoryError = false;
    this.checkAdType(cat.name, menu?.name);
    this.loadWorkflow(cat.id);
  }

  private checkAdType(categoryName: string, menuName?: string) {
    if (this.selectedCategoryId) {
      this.http.get<any[]>(`${this.apiUrl}/listings/adtypes/${this.selectedCategoryId}`)
        .subscribe(data => {
          this.adTypes = data;
          this.showAdType = data.length > 0;
          if (data.length > 0) {
            const defaultType = data.find(t => t.isDefault);
            this.annonce.adType = defaultType ? defaultType.label : data[0].label;
          }
        });
    }
  }

  @ViewChild('cropImage') cropImageRef!: ElementRef<HTMLImageElement>;
  photos: string[] = [];
  maxPhotos = 5;
  activeSlot = 0;
  showEditor = false;
  editingSlot = 0;
  editorRotation = 0;
  isCropping = false;
  cropStart = { x: 0, y: 0 };
  cropEnd = { x: 0, y: 0 };
  isDragging = false;

  get allSlotsFilled(): boolean {
    return this.photos.filter(p => p).length >= this.maxPhotos;
  }

  get emptySlots(): number[] {
    const remaining = this.maxPhotos - this.photos.length;
    return remaining > 0 ? Array.from({ length: remaining }, (_, i) => i) : [];
  }

  selectSlot(slot: number) {
    // Si aucune photo n'est encore tÃ©lÃ©chargÃ©e, forcer le slot 0 (couverture)
    if (this.photos.length === 0) {
      this.activeSlot = 0;
    } else {
      this.activeSlot = slot;
    }
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    if (fileInput) fileInput.click();
  }

  onSlotPhotoSelected(event: any) {
    const file = event.target.files[0];
    if (!file) return;
    this.readAndNormalizeImage(file, (dataUrl) => {
      while (this.photos.length <= this.activeSlot) {
        this.photos.push('');
      }
      this.photos[this.activeSlot] = dataUrl;
      this.photosError = false;
    });
    event.target.value = '';
  }

  onPhotosSelected(event: any) {
    const files: FileList = event.target.files;
    for (let i = 0; i < files.length && this.photos.length < this.maxPhotos; i++) {
      this.readAndNormalizeImage(files[i], (dataUrl) => {
        this.photos.push(dataUrl);
      });
    }
    event.target.value = '';
  }

  private readAndNormalizeImage(file: File, callback: (dataUrl: string) => void) {
    const reader = new FileReader();
    reader.onload = (e: any) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        callback(canvas.toDataURL('image/jpeg', 0.92));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  removePhoto(index: number) {
    this.photos.splice(index, 1);
  }

  openEditor(slot: number) {
    this.editingSlot = slot;
    this.editorRotation = 0;
    this.isCropping = false;
    this.showEditor = true;
  }

  closeEditor() {
    this.showEditor = false;
    this.isCropping = false;
  }

  rotatePhoto(degrees: number) {
    this.editorRotation += degrees;
  }

  cropPhoto() {
    this.isCropping = !this.isCropping;
    if (this.isCropping) {
      this.cropStart = { x: 25, y: 25 };
      this.cropEnd = { x: 75, y: 75 };
    }
  }

  onCropMouseDown(event: MouseEvent) {
    if (!this.isCropping) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.isDragging = true;
    this.cropStart = {
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100
    };
    this.cropEnd = { ...this.cropStart };
  }

  onCropMouseMove(event: MouseEvent) {
    if (!this.isDragging || !this.isCropping) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.cropEnd = {
      x: Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100)),
      y: Math.min(100, Math.max(0, ((event.clientY - rect.top) / rect.height) * 100))
    };
  }

  onCropMouseUp(event: MouseEvent) {
    this.isDragging = false;
  }

  get cropStyle() {
    const left = Math.min(this.cropStart.x, this.cropEnd.x);
    const top = Math.min(this.cropStart.y, this.cropEnd.y);
    const width = Math.abs(this.cropEnd.x - this.cropStart.x);
    const height = Math.abs(this.cropEnd.y - this.cropStart.y);
    return { left: left + '%', top: top + '%', width: width + '%', height: height + '%' };
  }

  saveEdit() {
    const img = new Image();
    img.src = this.photos[this.editingSlot];
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;

      if (this.isCropping && Math.abs(this.cropEnd.x - this.cropStart.x) > 5 && Math.abs(this.cropEnd.y - this.cropStart.y) > 5) {
        // Calculer les coordonnÃ©es de recadrage
        const left = Math.min(this.cropStart.x, this.cropEnd.x) / 100 * img.naturalWidth;
        const top = Math.min(this.cropStart.y, this.cropEnd.y) / 100 * img.naturalHeight;
        const width = Math.abs(this.cropEnd.x - this.cropStart.x) / 100 * img.naturalWidth;
        const height = Math.abs(this.cropEnd.y - this.cropStart.y) / 100 * img.naturalHeight;
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, left, top, width, height, 0, 0, width, height);
        this.photos[this.editingSlot] = canvas.toDataURL('image/jpeg', 0.9);
      } else if (this.editorRotation % 360 !== 0) {
        const rad = (this.editorRotation * Math.PI) / 180;
        const angle = ((this.editorRotation % 360) + 360) % 360;
        const isVertical = angle === 90 || angle === 270;
        canvas.width = isVertical ? img.naturalHeight : img.naturalWidth;
        canvas.height = isVertical ? img.naturalWidth : img.naturalHeight;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(rad);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        this.photos[this.editingSlot] = canvas.toDataURL('image/jpeg', 0.9);
      }
      this.closeEditor();
    };
  }

  searchAddress() {
    this.addressSubject.next(this.emploiForm.address);
  }

  loadWorkflow(categoryId: number) {
    this.workflowService.getWorkflowByCategory(categoryId).subscribe({
      next: (wf) => {
        this.applyWorkflow(wf);
      },
      error: () => {
        // If not found, try parent category (17 = Voitures)
        // The backend already does this, but just in case
        this.workflow = null;
        this.workflowSteps = [];
      }
    });
  }

  private applyWorkflow(wf: Workflow) {
    this.workflow = wf;
    // Exclude the 'title' step â€” handled by the static step 1
    this.workflowSteps = wf.steps.filter(s => s.stepKey !== 'title');
    if (Object.keys(this.formData).length === 0) {
      for (const step of this.workflowSteps) {
        for (const field of step.fields) {
          this.formData[field.fieldKey] = field.defaultValue || '';
        }
      }
      if (this.formData['email'] !== undefined) this.formData['email'] = this.authService.getEmail();
      if (this.formData['phone'] !== undefined) this.formData['phone'] = this.authService.getPhone();
    }
    this.saveState();
  }

  // workflowSteps[0] = currentStep 2, workflowSteps[1] = currentStep 3, etc.
  getWorkflowStep(stepIndex: number): WorkflowStep | null {
    if (!this.workflowSteps.length) return null;
    const idx = stepIndex - 2;
    return idx >= 0 && idx < this.workflowSteps.length ? this.workflowSteps[idx] : null;
  }

  getTotalSteps(): number {
    if (this.workflow && this.workflowSteps.length > 0) {
      return this.workflowSteps.length + 1; // step 1 (static) + workflow steps
    }
    return this.isEmploiCategory() ? 8 : 4;
  }

  validateCurrentStep(): boolean {
    if (this.currentStep === 1) {
      if (!this.selectedCategoryId || !this.annonce.category) {
        this.categoryError = true;
        return false;
      }
      return true;
    }

    if (this.workflow && this.workflowSteps.length > 0) {
      // workflowSteps[0] = currentStep 2, so index = currentStep - 2
      const idx = this.currentStep - 2;
      const step = idx >= 0 && idx < this.workflowSteps.length ? this.workflowSteps[idx] : null;

      if (step?.stepKey === 'photos' && step.isRequired) {
        if (this.photos.filter(p => p).length === 0) {
          this.photosError = true;
          return false;
        }
      }

      if (step) {
        let valid = true;
        for (const field of step.fields) {
          if (field.isRequired && this.isFieldVisible(field) && !this.formData[field.fieldKey]?.toString().trim()) {
            this.fieldErrors[field.fieldKey] = true;
            valid = false;
          }
        }
        if (step.stepKey === 'details' && this.isImmobilierCategory() && this.stepHasField(step, 'propertyType') && !this.formData['propertyType']) {
          this.fieldErrors['propertyType'] = true;
          valid = false;
        }
        if (step.stepKey === 'details' && this.isTelephoneCategory()) {
          if (!this.formData['telProduit']) { this.fieldErrors['telProduit'] = true; valid = false; }
          if (!this.formData['telEtat'])    { this.fieldErrors['telEtat']    = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isPhotoAudioVideoCategory()) {
          if (!this.formData['pavUnivers']) { this.fieldErrors['pavUnivers'] = true; valid = false; }
          if (!this.formData['pavEtat'])    { this.fieldErrors['pavEtat']    = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isTabletteCategory()) {
          if (!this.formData['tabProduit']) { this.fieldErrors['tabProduit'] = true; valid = false; }
          if (!this.formData['tabEtat'])    { this.fieldErrors['tabEtat']    = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isOrdinateursCategory()) {
          if (!this.formData['pcType'])  { this.fieldErrors['pcType']  = true; valid = false; }
          if (!this.formData['pcEtat'])  { this.fieldErrors['pcEtat']  = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isAccInfoCategory()) {
          if (!this.formData['accProduit']) { this.fieldErrors['accProduit'] = true; valid = false; }
          if (!this.formData['accEtat'])    { this.fieldErrors['accEtat']    = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isJeuxVideoCategory()) {
          if (!this.formData['jvMarque']) { this.fieldErrors['jvMarque'] = true; valid = false; }
          if (!this.formData['jvEtat'])   { this.fieldErrors['jvEtat']   = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isConsolesCategory()) {
          if (!this.formData['conMarque']) { this.fieldErrors['conMarque'] = true; valid = false; }
          if (!this.formData['conEtat'])   { this.fieldErrors['conEtat']   = true; valid = false; }
        }
        if (step.stepKey === 'details' && this.isAccTelephoneCategory()) {
          if (!this.formData['atlProduit']) { this.fieldErrors['atlProduit'] = true; valid = false; }
          if (!this.formData['atlEtat'])    { this.fieldErrors['atlEtat']    = true; valid = false; }
        }
        return valid;
      }
    }
    return true;
  }

  clearFieldError(fieldKey: string) {
    this.fieldErrors[fieldKey] = false;
  }

  // Searchable select methods
  onSelectSearch(fieldKey: string) {
    this.fieldDropdownOpen[fieldKey] = true;
  }

  isFieldVisible(field: StepField): boolean {
    if (!field.visibilityCondition) return true;
    try {
      const cond = JSON.parse(field.visibilityCondition);
      const depValue = this.formData[cond.field];
      if (!depValue) return false;
      return cond.values.includes(depValue);
    } catch { return true; }
  }

  openSelectDropdown(fieldKey: string) {
    // Close all other dropdowns first
    const wasOpen = this.fieldDropdownOpen[fieldKey];
    this.fieldDropdownOpen = {};
    if (!wasOpen) {
      this.fieldDropdownOpen[fieldKey] = true;
    }
    this.fieldSearchTerms[fieldKey] = '';
  }

  selectOption(fieldKey: string, value: string) {
    this.formData[fieldKey] = value;
    this.fieldDropdownOpen[fieldKey] = false;
    this.fieldSearchTerms[fieldKey] = '';
  }

  getFilteredOptions(field: StepField): any[] {
    const search = (this.fieldSearchTerms[field.fieldKey] || '').toLowerCase();
    if (!search) return field.options;
    return field.options.filter((o: any) => o.label.toLowerCase().includes(search));
  }

  getFilteredDependentOptions(field: StepField): any[] {
    const options = this.getDependentOptions(field);
    const search = (this.fieldSearchTerms[field.fieldKey] || '').toLowerCase();
    if (!search) return options;
    return options.filter((o: any) => o.label.toLowerCase().includes(search));
  }

  getSelectedLabel(field: StepField): string {
    const val = this.formData[field.fieldKey];
    const opt = field.options.find((o: any) => o.value === val);
    return opt ? opt.label : val;
  }

  getSelectedDependentLabel(field: StepField): string {
    const val = this.formData[field.fieldKey];
    const opts = this.getDependentOptions(field);
    const opt = opts.find((o: any) => o.value === val);
    return opt ? opt.label : val;
  }

  prefillTitleField(fieldKey: string) {
    if (!this.formData[fieldKey] && this.annonce.title) {
      this.formData[fieldKey] = this.annonce.title;
    }
  }

  isMultiselectChecked(fieldKey: string, value: string): boolean {
    const current = this.formData[fieldKey];
    if (!current) return false;
    const arr = Array.isArray(current) ? current : current.split(',');
    return arr.includes(value);
  }

  toggleMultiselect(fieldKey: string, value: string) {
    let current = this.formData[fieldKey];
    let arr: string[] = [];
    if (current) {
      arr = Array.isArray(current) ? current : current.split(',');
    }
    const idx = arr.indexOf(value);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(value);
    this.formData[fieldKey] = arr;
    this.clearFieldError(fieldKey);
  }

  // Also pre-fill when entering the step
  private prefillDescriptionStep() {
    if (this.formData['description'] !== undefined && !this.formData['description'] && this.annonce.title) {
      this.formData['description'] = this.annonce.title;
    }
  }

  onDateMonthInput(fieldKey: string) {
    let val = this.formData[fieldKey]?.replace(/[^0-9]/g, '') || '';
    if (val.length > 2) {
      val = val.substring(0, 2) + '/' + val.substring(2, 6);
    }
    this.formData[fieldKey] = val;
  }

  onImmatInput(fieldKey: string) {
    let val = (this.formData[fieldKey] || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    // Format: 123 TU 4567
    // Auto-insert TU after first 1-3 digits
    const digits = val.replace(/[^0-9]/g, '');
    const letters = val.replace(/[^A-Z]/g, '');

    if (letters.includes('TU')) {
      // Already has TU, just format spacing
      const parts = val.split('TU');
      const before = parts[0].replace(/[^0-9]/g, '').substring(0, 3);
      const after = (parts[1] || '').replace(/[^0-9]/g, '').substring(0, 4);
      this.formData[fieldKey] = after ? `${before} TU ${after}` : before.length >= 1 ? `${before} TU ${after}` : before;
    } else {
      // No TU yet - auto-insert after digits if user typed enough
      const nums = val.replace(/[^0-9]/g, '');
      if (nums.length <= 3) {
        this.formData[fieldKey] = nums;
      } else {
        const first = nums.substring(0, 3);
        const rest = nums.substring(3, 7);
        this.formData[fieldKey] = `${first} TU ${rest}`;
      }
    }
  }

  validateImmatriculation() {
    const immat = (this.formData['immatriculation'] || '').trim().toUpperCase();
    this.immatError = '';
    this.immatSuccess = '';

    if (!immat) {
      this.immatError = 'Veuillez saisir un numÃ©ro d\'immatriculation.';
      return;
    }

    // Tunisian plate format: 123 TU 1234 or 123TU1234
    const tunisianFormat = /^(\d{1,3})\s*(?:TU|ØªÙˆÙ†Ø³)\s*(\d{1,4})$/i;
    if (!tunisianFormat.test(immat)) {
      this.immatError = 'Format invalide. Le format tunisien est : 123 TU 4567';
      return;
    }

    this.immatLoading = true;
    this.http.get<any>(`${this.apiUrl}/vehicle/lookup/${encodeURIComponent(immat)}`).subscribe({
      next: (data) => {
        this.immatLoading = false;
        if (data && data.brand) {
          this.immatSuccess = `VÃ©hicule identifiÃ© : ${data.brand} ${data.model || ''} (${data.year || ''})`;
          // Auto-fill form fields
          if (data.brand) this.formData['brand'] = data.brand.toLowerCase();
          if (data.model) this.formData['model'] = data.model.toLowerCase().replace(/\s+/g, '_');
          if (data.year) this.formData['year'] = data.year.toString();
          if (data.fuel) this.formData['fuel'] = data.fuel.toLowerCase();
          if (data.gearbox) this.formData['gearbox'] = data.gearbox.toLowerCase();
          if (data.fiscalPower) this.formData['fiscalPower'] = data.fiscalPower;
          if (data.dinPower) this.formData['dinPower'] = data.dinPower;
          if (data.firstCirculation) this.formData['firstCirculation'] = data.firstCirculation;
        } else {
          this.immatSuccess = 'Immatriculation validÃ©e. Veuillez remplir les informations manuellement.';
        }
      },
      error: () => {
        this.immatLoading = false;
        this.immatSuccess = 'Immatriculation validÃ©e. Aucune information trouvÃ©e, veuillez remplir manuellement.';
      }
    });
  }

  getDependentOptions(field: StepField): any[] {
    if (field.fieldKey === 'model') {
      const brand = this.formData['brand'];
      const vehicleType = this.formData['vehicleType'];
      // Caravaning: model depends on vehicleType
      if (this.annonce.category.toLowerCase().includes('caravan') || this.caravanModels[vehicleType]) {
        return this.caravanModels[vehicleType] || [];
      }
      // Moto: model depends on brand
      if (!brand) return [];
      if (this.annonce.category.toLowerCase().includes('moto') || this.formData['cylindree'] || this.formData['motoType']) {
        return this.motoModels[brand] || [{value:'autre',label:'Autre'}];
      }
      // Utilitaire: model depends on brand
      if (this.annonce.category.toLowerCase().includes('utilitaire')) {
        return this.utilitaireModels[brand] || [{value:'autre',label:'Autre'}];
      }
      // Car: model depends on brand
      return this.carModels[brand] || [{value:'autre',label:'Autre'}];
    }
    if (field.fieldKey === 'motoType') {
      const vType = this.formData['vehicleType'];
      if (!vType) return [];
      return this.motoTypesByVehicle[vType] || [];
    }
    return field.options;
  }

  utilitaireModels: { [brand: string]: { value: string; label: string }[] } = {
    renault: [{value:'master',label:'Master'},{value:'trafic',label:'Trafic'},{value:'kangoo',label:'Kangoo'},{value:'express',label:'Express'}],
    peugeot: [{value:'boxer',label:'Boxer'},{value:'expert',label:'Expert'},{value:'partner',label:'Partner'},{value:'rifter',label:'Rifter'}],
    citroen: [{value:'jumper',label:'Jumper'},{value:'jumpy',label:'Jumpy'},{value:'berlingo',label:'Berlingo'},{value:'nemo',label:'Nemo'}],
    fiat: [{value:'ducato',label:'Ducato'},{value:'scudo',label:'Scudo'},{value:'doblo',label:'Doblo'},{value:'fiorino',label:'Fiorino'}],
    ford: [{value:'transit',label:'Transit'},{value:'transit_custom',label:'Transit Custom'},{value:'transit_connect',label:'Transit Connect'},{value:'ranger',label:'Ranger'}],
    mercedes: [{value:'sprinter',label:'Sprinter'},{value:'vito',label:'Vito'},{value:'citan',label:'Citan'}],
    volkswagen: [{value:'crafter',label:'Crafter'},{value:'transporter',label:'Transporter'},{value:'caddy',label:'Caddy'},{value:'amarok',label:'Amarok'}],
    iveco: [{value:'daily',label:'Daily'},{value:'eurocargo',label:'Eurocargo'},{value:'stralis',label:'Stralis'}],
    opel: [{value:'movano',label:'Movano'},{value:'vivaro',label:'Vivaro'},{value:'combo',label:'Combo'}],
    nissan: [{value:'nv400',label:'NV400'},{value:'nv300',label:'NV300'},{value:'nv200',label:'NV200'},{value:'navara',label:'Navara'}],
    toyota: [{value:'proace',label:'Proace'},{value:'proace_city',label:'Proace City'},{value:'hilux',label:'Hilux'}],
    man: [{value:'tge',label:'TGE'},{value:'tgl',label:'TGL'},{value:'tgm',label:'TGM'}],
    daf: [{value:'lf',label:'LF'},{value:'cf',label:'CF'},{value:'xf',label:'XF'}],
    scania: [{value:'serie_p',label:'Serie P'},{value:'serie_g',label:'Serie G'},{value:'serie_r',label:'Serie R'}],
    volvo: [{value:'fl',label:'FL'},{value:'fe',label:'FE'},{value:'fh',label:'FH'}],
    autre: [{value:'autre',label:'Autre'}]
  };

  caravanModels: { [type: string]: { value: string; label: string }[] } = {
    alcove: [{value:'challenger',label:'Challenger'},{value:'chausson',label:'Chausson'},{value:'rimor',label:'Rimor'},{value:'mclouis',label:'McLouis'},{value:'roller_team',label:'Roller Team'},{value:'sunlight',label:'Sunlight'},{value:'elnagh',label:'Elnagh'},{value:'ci',label:'CI'},{value:'benimar',label:'Benimar'},{value:'pilote',label:'Pilote'}],
    semi_integre: [{value:'chausson_flash',label:'Chausson Flash'},{value:'chausson_welcome',label:'Chausson Welcome'},{value:'challenger_mageo',label:'Challenger Mageo'},{value:'challenger_genesis',label:'Challenger Genesis'},{value:'benimar_mileo',label:'Benimar Mileo'},{value:'benimar_tessoro',label:'Benimar Tessoro'},{value:'sunlight_t',label:'Sunlight T'},{value:'carado_t',label:'Carado T'},{value:'burstner',label:'Burstner'}],
    integre: [{value:'rapido',label:'Rapido'},{value:'pilote_galaxy',label:'Pilote Galaxy'},{value:'hymer_b',label:'Hymer B-Class'},{value:'carthago',label:'Carthago C-Tourer'},{value:'burstner_elegance',label:'Burstner Elegance'},{value:'dethleffs_globetrotter',label:'Dethleffs Globetrotter'},{value:'niesmann',label:'Niesmann+Bischoff'},{value:'concorde',label:'Concorde'}],
    fourgonnette: [{value:'fiat_ducato',label:'Fiat Ducato amenage'},{value:'renault_trafic',label:'Renault Trafic amenage'},{value:'vw_california',label:'Volkswagen California'},{value:'ford_transit',label:'Ford Transit amenage'},{value:'mercedes_marco_polo',label:'Mercedes Marco Polo'},{value:'campereve',label:'Campereve'},{value:'font_vendome',label:'Font Vendome'},{value:'possl',label:'Possl'},{value:'globecar',label:'Globecar'}],
    caravane: [{value:'sterckeman',label:'Sterckeman'},{value:'caravelair',label:'Caravelair'},{value:'hobby',label:'Hobby'},{value:'fendt',label:'Fendt'},{value:'burstner',label:'Burstner'},{value:'dethleffs',label:'Dethleffs'},{value:'knaus',label:'Knaus'},{value:'tabbert',label:'Tabbert'},{value:'eriba',label:'Eriba'},{value:'raclet',label:'Raclet'},{value:'trigano',label:'Trigano'},{value:'jamet',label:'Jamet'}],
    autre: [{value:'autre',label:'Autre'}]
  };

  motoTypesByVehicle: { [key: string]: { value: string; label: string }[] } = {
    moto: [{value:'sportive',label:'Sportive'},{value:'roadster',label:'Roadster'},{value:'trail',label:'Trail / Enduro'},{value:'custom',label:'Custom / Cruiser'},{value:'touring',label:'Touring / GT'},{value:'cafe_racer',label:'Cafe Racer'},{value:'cross',label:'Cross / Supermotard'},{value:'classique',label:'Classique / Vintage'},{value:'autre',label:'Autre'}],
    scooter: [{value:'urbain',label:'Urbain'},{value:'gt',label:'GT / Maxi-scooter'},{value:'3_roues',label:'3 roues'},{value:'electrique',label:'Electrique'},{value:'autre',label:'Autre'}],
    quad: [{value:'sport',label:'Sport'},{value:'utilitaire',label:'Utilitaire'},{value:'enfant',label:'Enfant'},{value:'autre',label:'Autre'}],
    sidecar: [{value:'classique',label:'Classique'},{value:'moderne',label:'Moderne'},{value:'autre',label:'Autre'}],
    autre: [{value:'autre',label:'Autre'}]
  };

  motoModels: { [brand: string]: { value: string; label: string }[] } = {
    aprilia: [{value:'rs50',label:'RS 50'},{value:'rs125',label:'RS 125'},{value:'rs660',label:'RS 660'},{value:'rsv4',label:'RSV4'},{value:'tuono125',label:'Tuono 125'},{value:'tuono660',label:'Tuono 660'},{value:'tuono_v4',label:'Tuono V4'},{value:'shiver750',label:'Shiver 750'},{value:'dorsoduro',label:'Dorsoduro 900'},{value:'scarabeo',label:'Scarabeo'}],
    benelli: [{value:'tnt125',label:'TNT 125'},{value:'tnt300',label:'TNT 300'},{value:'tnt600',label:'TNT 600'},{value:'leoncino125',label:'Leoncino 125'},{value:'leoncino500',label:'Leoncino 500'},{value:'leoncino800',label:'Leoncino 800'},{value:'trk502',label:'TRK 502'},{value:'trk702',label:'TRK 702'},{value:'imperiale400',label:'Imperiale 400'}],
    bmw: [{value:'s1000rr',label:'S1000RR'},{value:'s1000r',label:'S1000R'},{value:'s1000xr',label:'S1000XR'},{value:'r1250gs',label:'R1250GS'},{value:'r1250r',label:'R1250R'},{value:'r1250rt',label:'R1250RT'},{value:'f750gs',label:'F750GS'},{value:'f850gs',label:'F850GS'},{value:'f900r',label:'F900R'},{value:'f900xr',label:'F900XR'},{value:'g310r',label:'G310R'},{value:'g310gs',label:'G310GS'},{value:'k1600gt',label:'K1600GT'}],
    ducati: [{value:'monster',label:'Monster'},{value:'panigale_v2',label:'Panigale V2'},{value:'panigale_v4',label:'Panigale V4'},{value:'supersport',label:'Supersport 950'},{value:'hypermotard',label:'Hypermotard 950'},{value:'multistrada_v4',label:'Multistrada V4'},{value:'scrambler',label:'Scrambler'},{value:'diavel',label:'Diavel'},{value:'streetfighter_v4',label:'Streetfighter V4'}],
    harley: [{value:'sportster883',label:'Sportster 883'},{value:'sportster1200',label:'Sportster 1200'},{value:'iron883',label:'Iron 883'},{value:'fortyeight',label:'Forty-Eight'},{value:'fat_boy',label:'Fat Boy'},{value:'fat_bob',label:'Fat Bob'},{value:'street_bob',label:'Street Bob'},{value:'low_rider',label:'Low Rider'},{value:'road_king',label:'Road King'},{value:'street_glide',label:'Street Glide'},{value:'road_glide',label:'Road Glide'},{value:'pan_america',label:'Pan America'}],
    honda: [{value:'cbr125',label:'CBR 125'},{value:'cbr500',label:'CBR 500'},{value:'cbr650r',label:'CBR 650R'},{value:'cbr1000rr',label:'CBR 1000RR'},{value:'cb500f',label:'CB 500F'},{value:'cb650r',label:'CB 650R'},{value:'cb1000r',label:'CB 1000R'},{value:'africa_twin',label:'Africa Twin'},{value:'nc750',label:'NC 750'},{value:'forza125',label:'Forza 125'},{value:'forza350',label:'Forza 350'},{value:'pcx125',label:'PCX 125'},{value:'goldwing',label:'Goldwing'}],
    kawasaki: [{value:'z125',label:'Z125'},{value:'z400',label:'Z400'},{value:'z650',label:'Z650'},{value:'z900',label:'Z900'},{value:'z1000',label:'Z1000'},{value:'ninja400',label:'Ninja 400'},{value:'ninja650',label:'Ninja 650'},{value:'zx6r',label:'ZX-6R'},{value:'zx10r',label:'ZX-10R'},{value:'versys650',label:'Versys 650'},{value:'versys1000',label:'Versys 1000'},{value:'vulcan_s',label:'Vulcan S'}],
    ktm: [{value:'duke125',label:'Duke 125'},{value:'duke200',label:'Duke 200'},{value:'duke390',label:'Duke 390'},{value:'duke690',label:'Duke 690'},{value:'duke790',label:'Duke 790'},{value:'duke890',label:'Duke 890'},{value:'duke1290',label:'Super Duke 1290'},{value:'rc390',label:'RC 390'},{value:'adv390',label:'Adventure 390'},{value:'adv890',label:'Adventure 890'},{value:'adv1290',label:'Adventure 1290'}],
    malaguti: [{value:'xsm50',label:'XSM 50'},{value:'xtm50',label:'XTM 50'},{value:'drakon125',label:'Drakon 125'},{value:'monte_pro',label:'Monte Pro 125'},{value:'madison',label:'Madison'},{value:'phantom',label:'Phantom'}],
    peugeot: [{value:'kisbee50',label:'Kisbee 50'},{value:'speedfight',label:'Speedfight'},{value:'django',label:'Django'},{value:'tweet',label:'Tweet'},{value:'citystar',label:'Citystar'},{value:'metropolis',label:'Metropolis 400'}],
    suzuki: [{value:'gsxr600',label:'GSX-R 600'},{value:'gsxr750',label:'GSX-R 750'},{value:'gsxr1000',label:'GSX-R 1000'},{value:'gsxs750',label:'GSX-S 750'},{value:'gsxs1000',label:'GSX-S 1000'},{value:'sv650',label:'SV 650'},{value:'vstrom650',label:'V-Strom 650'},{value:'vstrom1000',label:'V-Strom 1000'},{value:'burgman',label:'Burgman'}],
    triumph: [{value:'street_triple',label:'Street Triple'},{value:'speed_triple',label:'Speed Triple'},{value:'tiger800',label:'Tiger 800'},{value:'tiger900',label:'Tiger 900'},{value:'tiger1200',label:'Tiger 1200'},{value:'bonneville',label:'Bonneville'},{value:'scrambler',label:'Scrambler'},{value:'thruxton',label:'Thruxton'},{value:'rocket3',label:'Rocket 3'}],
    yamaha: [{value:'mt07',label:'MT-07'},{value:'mt09',label:'MT-09'},{value:'mt10',label:'MT-10'},{value:'mt125',label:'MT-125'},{value:'r125',label:'R125'},{value:'r3',label:'R3'},{value:'r6',label:'R6'},{value:'r1',label:'R1'},{value:'xsr700',label:'XSR 700'},{value:'xsr900',label:'XSR 900'},{value:'tracer700',label:'Tracer 700'},{value:'tracer900',label:'Tracer 900'},{value:'tenere700',label:'T\u00e9n\u00e9r\u00e9 700'},{value:'xmax',label:'XMAX'},{value:'tmax',label:'TMAX'}],
    mbk: [{value:'booster',label:'Booster'},{value:'booster_spirit',label:'Booster Spirit'},{value:'booster_naked',label:'Booster Naked'},{value:'booster_rocket',label:'Booster Rocket'},{value:'nitro',label:'Nitro'},{value:'ovetto',label:'Ovetto'},{value:'mach_g',label:'Mach G'},{value:'stunt',label:'Stunt'},{value:'x_limit_50',label:'X-Limit 50'},{value:'x_power_50',label:'X-Power 50'},{value:'flipper',label:'Flipper'},{value:'evolis_50',label:'Evolis 50'},{value:'evolis_125',label:'Evolis 125'},{value:'flame_125',label:'Flame 125'},{value:'waap_125',label:'Waap 125'},{value:'cityliner_125',label:'Cityliner 125'},{value:'doodo_125',label:'Doodo 125'},{value:'x_limit_enduro',label:'X-Limit Enduro'},{value:'x_limit_supermotard',label:'X-Limit Supermotard'},{value:'x_power_125',label:'X-Power 125'},{value:'skyliner',label:'Skyliner'},{value:'kilibre',label:'Kilibre'},{value:'tryptik',label:'Tryptik'},{value:'ocito',label:'Ocito'}],
    autre: [{value:'autre',label:'Autre'}]
  };

  generateDescription(fieldKey: string) {
    this.aiGenerating = true;
    const context: any = { title: this.annonce.title, category: this.annonce.category };

    if (this.isPhotoAudioVideoCategory()) {
      const rawUnivers  = this.formData['pavUnivers']  || '';
      const rawProduit  = this.formData['pavProduit']  || '';
      const rawMarque   = this.formData['pavMarque']   || '';
      const rawCouleur  = this.formData['pavCouleur']  || '';
      const rawGarantie = this.formData['pavGarantie'] || '';
      const rawEtat     = this.formData['pavEtat']     || '';
      if (rawUnivers)  context['univers']  = this.getPavUniversLabel(rawUnivers);
      if (rawProduit)  context['produit']  = this.getPavProduitLabel(rawProduit);
      if (rawMarque)   context['marque']   = this.getPavMarqueLabel(rawMarque);
      if (this.formData['pavAnnee']) context['annee'] = this.formData['pavAnnee'];
      if (rawCouleur)  context['couleur']  = this.getPavCouleurLabel(rawCouleur);
      if (rawGarantie === 'true' || rawGarantie === true) context['garantie'] = 'Oui';
      if (rawEtat)     context['etat']     = this.getPavEtatLabel(rawEtat);
    } else if (this.isTelephoneCategory()) {
      const rawProduit  = this.formData['telProduit']  || '';
      const rawMarque   = this.formData['telMarque']   || '';
      const rawStockage = this.formData['telStockage'] || '';
      const rawCouleur  = this.formData['telCouleur']  || '';
      const rawGarantie = this.formData['telGarantie'] || '';
      const rawEtat     = this.formData['telEtat']     || '';
      if (rawProduit)  context['produit']  = this.getTelProduitLabel(rawProduit);
      if (rawMarque)   context['marque']   = this.getTelMarqueLabel(rawMarque);
      if (rawStockage) context['stockage'] = this.getTelStockageLabel(rawStockage);
      if (this.formData['telAnnee']) context['annee'] = this.formData['telAnnee'];
      if (rawCouleur)  context['couleur']  = this.getTelCouleurLabel(rawCouleur);
      if (rawGarantie === 'true' || rawGarantie === true) context['garantie'] = 'Oui';
      if (rawEtat)     context['etat']     = this.getTelEtatLabel(rawEtat);
    } else if (this.isTabletteCategory()) {
      const rawProduit  = this.formData['tabProduit']  || '';
      const rawMarque   = this.formData['tabMarque']   || '';
      const rawEcran    = this.formData['tabEcran']    || '';
      const rawStockage = this.formData['tabStockage'] || '';
      const rawCouleur  = this.formData['tabCouleur']  || '';
      const rawGarantie = this.formData['tabGarantie'] || '';
      const rawEtat     = this.formData['tabEtat']     || '';
      if (rawProduit)  context['produit']  = this.getTabProduitLabel(rawProduit);
      if (rawMarque)   context['marque']   = this.getTabMarqueLabel(rawMarque);
      if (rawEcran)    context['ecran']    = this.getTabEcranLabel(rawEcran);
      if (rawStockage) context['stockage'] = this.getTabStockageLabel(rawStockage);
      if (this.formData['tabAnnee']) context['annee'] = this.formData['tabAnnee'];
      if (rawCouleur)  context['couleur']  = this.getTabCouleurLabel(rawCouleur);
      if (rawGarantie === 'true' || rawGarantie === true) context['garantie'] = 'Oui';
      if (rawEtat)     context['etat']     = this.getTabEtatLabel(rawEtat);
    } else if (this.isAccTelephoneCategory()) {
      const rawProduit = this.formData['atlProduit'] || '';
      const rawMarque  = this.formData['atlMarque']  || '';
      const rawCouleur = this.formData['atlCouleur'] || '';
      const rawEtat    = this.formData['atlEtat']    || '';
      if (rawProduit) context['produit'] = this.getAtlProduitLabel(rawProduit);
      if (rawMarque)  context['marque']  = this.getAtlMarqueLabel(rawMarque);
      if (rawCouleur) context['couleur'] = this.getAtlCouleurLabel(rawCouleur);
      if (rawEtat)    context['etat']    = this.getAtlEtatLabel(rawEtat);
    } else if (this.isJeuxVideoCategory()) {
      const rawMarque  = this.formData['jvMarque']  || '';
      const rawModele  = this.formData['jvModele']  || '';
      const rawEtat    = this.formData['jvEtat']    || '';
      if (rawMarque)  context['marque']  = this.getConMarqueLabel(rawMarque);
      if (rawModele)  context['modele']  = this.getConModeleLabel(rawMarque, rawModele);
      if (rawEtat)    context['etat']    = this.getConEtatLabel(rawEtat);
    } else if (this.isConsolesCategory()) {
      const rawType    = this.formData['conType']           || '';
      const rawMarque  = this.formData['conMarque']         || '';
      const rawModele  = this.formData['conModele']         || '';
      const rawTypeAcc = this.formData['conTypeAccessoire'] || '';
      const rawCouleur = this.formData['conCouleur']        || '';
      const rawGarantie= this.formData['conGarantie']       || '';
      const rawEtat    = this.formData['conEtat']           || '';
      if (rawType)    context['type']            = rawType === 'console' ? 'Console' : 'Accessoire';
      if (rawMarque)  context['marque']           = this.getConMarqueLabel(rawMarque);
      if (rawModele)  context['modele']           = this.getConModeleLabel(rawMarque, rawModele);
      if (rawTypeAcc) context['typeAccessoire']   = this.getConTypeAccessoireLabel(rawTypeAcc);
      if (rawCouleur) context['couleur']          = this.getConCouleurLabel(rawCouleur);
      if (this.formData['conAnnee']) context['annee'] = this.formData['conAnnee'];
      if (rawGarantie === 'true' || rawGarantie === true) context['garantie'] = 'Oui';
      if (rawEtat)    context['etat']             = this.getConEtatLabel(rawEtat);
    } else if (this.isAccInfoCategory()) {
      const typeLabels: { [k: string]: string } = {
        fixe: 'Fixe', portable: 'Portable', unite_centrale: 'Unit\u00e9 centrale (seule)'
      };
      const usageLabels: { [k: string]: string } = {
        gaming: 'Gaming', polyvalent: 'Polyvalent', bureautique: 'Bureautique'
      };
      const marqueLabels: { [k: string]: string } = {
        apple: 'Apple', samsung: 'Samsung', hp: 'HP', dell: 'Dell', lenovo: 'Lenovo',
        microsoft: 'Microsoft', asus: 'Asus', acer: 'Acer', msi: 'MSI', autre: 'Autre'
      };
      const etatLabels: { [k: string]: string } = {
        neuf: '\u00c9tat neuf', tres_bon: 'Tr\u00e8s bon \u00e9tat', bon: 'Bon \u00e9tat',
        satisfaisant: '\u00c9tat satisfaisant', pieces: 'Pour pi\u00e8ces'
      };
      const rawType   = this.formData['pcType']   || '';
      const rawUsage  = this.formData['pcUsage']  || '';
      const rawMarque = this.formData['pcMarque'] || '';
      const rawEcran  = this.formData['pcEcran']  || '';
      const rawEtat   = this.formData['pcEtat']   || '';
      if (rawType)   context['type']   = typeLabels[rawType]   ?? rawType;
      if (rawUsage)  context['usage']  = usageLabels[rawUsage]  ?? rawUsage;
      if (rawMarque) context['marque'] = marqueLabels[rawMarque] ?? rawMarque;
      if (rawEcran)  context['ecran']  = this.getPcEcranLabel(rawEcran);
      if (this.formData['pcAnnee']) context['annee'] = this.formData['pcAnnee'];
      if (rawEtat)   context['etat']   = etatLabels[rawEtat]   ?? rawEtat;
    } else if (this.isBureauFournituresCategory()) {
      context['description'] = this.annonce.title || '';
    } else if (this.isPoidsLourdsCategory()) {
      const typeLabels: { [k: string]: string } = {
        camion: 'Camion', bus: 'Bus', tracteur_routier: 'Tracteur routier',
        remorque: 'Remorque', semi_remorque: 'Semi remorque',
        piece_accessoire: 'Pi\u00e8ce d\u00e9tach\u00e9e & accessoire', autres: 'Autres'
      };
      const raw = this.formData['plType'] || '';
      if (raw) context['type'] = typeLabels[raw] ?? raw;
    } else if (this.isBtpChantierCategory()) {
      const typeLabels: { [k: string]: string } = {
        bulldozer: 'Bulldozer', chargeuse: 'Chargeuse', grues: 'Grues', pelle: 'Pelle',
        piece_accessoire: 'Pi\u00e8ce d\u00e9tach\u00e9e & accessoire', tombereau: 'Tombereau',
        tractopelle: 'Tractopelle', autres: 'Autres'
      };
      const rawType  = this.formData['btpType']  || '';
      const rawAnnee = this.formData['btpAnnee'] || '';
      if (rawType)  context['type']  = typeLabels[rawType]  ?? rawType;
      if (rawAnnee) context['annee'] = rawAnnee === '1925_ou_avant' ? '1925 ou avant' : rawAnnee;
    } else if (this.isMaterielAgricoleCategory()) {
      const typeLabels: { [k: string]: string } = {
        broyeur_epareuse: 'Broyeur, épareuse', epandage: 'Epandage',
        elevage: 'Matériel d\'élevage', fenaison: 'Matériel de fenaison',
        recolte: 'Matériel de récolte', outils_sol: 'Outils du sol',
        piece_accessoire: 'Pièce détachée & accessoire', pulverisateur: 'Pulvérisateur',
        remorque_agricole: 'Remorque agricole', semoir: 'Semoir', autres: 'Autres'
      };
      const rawType  = this.formData['agriType']  || '';
      const rawAnnee = this.formData['agriAnnee'] || '';
      if (rawType)  context['type']  = typeLabels[rawType]  ?? rawType;
      if (rawAnnee) context['annee'] = rawAnnee === '1925_ou_avant' ? '1925 ou avant' : rawAnnee;
    } else if (this.isEquipementsVelosCategory()) {
      const eqvLabels: { [k: string]: { [v: string]: string } } = {
        eqvUnivers:   { femme: 'Femme', homme: 'Homme', enfant: 'Enfant', mixte: 'Mixte' },
        eqvProduit:   { antivol: 'Antivol', bequille: 'B\u00e9quille', bidon_porte_bidon: 'Bidon et porte-bidon', casque: 'Casque', compteur_gps: 'Compteur et GPS v\u00e9lo', eclairage: '\u00c9clairage', gants: 'Gants de cyclisme', garde_boue: 'Garde-boue', guidon: 'Guidon', housse_transport: 'Housse de transport', lunettes_masque: 'Lunettes et masque', objets_reflechissants: 'Objets r\u00e9fl\u00e9chissants', outils_kit: 'Outils et Kit de r\u00e9paration', pompe: 'Pompe \u00e0 v\u00e9lo', porte_bagages: 'Porte-bagages et panier', racks_porte_velo: 'Racks et porte-v\u00e9lo', roues_chambres: 'Roues et chambres \u00e0 air', sacoche_bagagerie: 'Sacoche et bagagerie', selle: 'Selle', vetements_velo: 'V\u00eatements v\u00e9lo', autre: 'Autre' },
        eqvMarque:    { sans_marque: 'Sans marque', autre: 'Autre' },
        eqvTaille:    { xs: 'XS', s: 'S', m: 'M', l: 'L', xl: 'XL' },
        eqvCondition: { neuf: '\u00c9tat neuf', tres_bon: 'Tr\u00e8s bon \u00e9tat', bon: 'Bon \u00e9tat', satisfaisant: '\u00c9tat satisfaisant', pieces: 'Pour pi\u00e8ces' }
      };
      const eqvKeyMap: { [k: string]: string } = { eqvUnivers: 'univers', eqvProduit: 'produit', eqvMarque: 'marque', eqvTaille: 'taille', eqvCondition: 'etat' };
      for (const [fk, ck] of Object.entries(eqvKeyMap)) {
        const raw = this.formData[fk];
        if (raw) context[ck] = eqvLabels[fk]?.[raw] ?? raw;
      }
    } else if (this.isVelosCategory()) {
      // Map vélos-specific keys to normalized names the AI understands
      const bikeLabels: { [k: string]: { [v: string]: string } } = {
        bikeUnivers:   { femme: 'Femme', homme: 'Homme', enfant: 'Enfant', mixte: 'Mixte' },
        bikeType:      { enfant: 'Enfant', vtt: 'VTT', loisirs_vtc: 'Vélo de loisirs / VTC', route: 'Vélo de route', bmx: 'BMX', electrique: 'Vélo électrique', pliant: 'Vélo pliant', ville: 'Vélo de ville', cargo: 'Vélo cargo', pignon_fixe: 'Pignon fixe', tandem: 'Tandem', hollandais: 'Vélo hollandais', fatbike: 'Fatbike', adolescent: 'Adolescent', triathlon: 'Vélo de triathlon', autre: 'Autre' },
        bikeSize:      { xs: 'XS', s: 'S', m: 'M', l: 'L', xl: 'XL' },
        bikeWheelSize: { '10': '10"', '12': '12"', '16': '16"', '18': '18"', '20': '20"', '22': '22"', '24': '24"', '26': '26"', '27_5': '27,5"', '28': '28"', '29': '29"', autre: 'Autre' },
        bikeBrand:     { sans_marque: 'Sans marque', autre: 'Autre' },
        bikeColor:     { beige: 'Beige', blanc: 'Blanc', bleu: 'Bleu', gris: 'Gris', jaune: 'Jaune', marron: 'Marron', multicolore: 'Multicolore', noir: 'Noir', orange: 'Orange', rose: 'Rose', rouge: 'Rouge', vert: 'Vert', violet: 'Violet', autre: 'Autre' },
        bikeCondition: { neuf: 'État neuf', tres_bon: 'Très bon état', bon: 'Bon état', satisfaisant: 'État satisfaisant', pieces: 'Pour pièces' }
      };
      const keyMap: { [k: string]: string } = { bikeUnivers: 'univers', bikeType: 'type', bikeSize: 'taille_cadre', bikeWheelSize: 'taille_roue', bikeBrand: 'marque', bikeColor: 'couleur', bikeCondition: 'etat' };
      for (const [fk, ck] of Object.entries(keyMap)) {
        const raw = this.formData[fk];
        if (raw) context[ck] = bikeLabels[fk]?.[raw] ?? raw;
      }
    } else {
      for (const key of Object.keys(this.formData)) {
        if (this.formData[key] && key !== fieldKey) context[key] = this.formData[key];
      }
    }

    this.http.post<any>(`${this.apiUrl}/ai/generate-description`, context).subscribe({
      next: (res) => {
        this.aiGenerating = false;
        if (res && res.description) this.formData[fieldKey] = res.description;
        else this.formData[fieldKey] = this.buildFallbackDescription();
      },
      error: () => {
        this.aiGenerating = false;
        this.formData[fieldKey] = this.buildFallbackDescription();
      }
    });
  }

  private buildFallbackDescription(): string {
    if (this.isJeuxVideoCategory()) {
      return this.buildJeuxVideoFallbackDescription();
    }
    if (this.isTelephoneCategory()) {
      return this.buildTelephoneFallbackDescription();
    }
    if (this.isConsolesCategory()) {
      return this.buildConsolesFallbackDescription();
    }
    if (this.isAccTelephoneCategory()) {
      return this.buildAccTelephoneFallbackDescription();
    }
    if (this.isPhotoAudioVideoCategory()) {
      return this.buildPhotoAudioVideoFallbackDescription();
    }
    if (this.isTabletteCategory()) {
      return this.buildTablettesFallbackDescription();
    }
    if (this.isBureauFournituresCategory()) {
      return this.buildBureauFournituresFallbackDescription();
    }
    if (this.isEquipementsCommercesCategory()) {
      return '';
    }
    if (this.isMaterielMedicalCategory()) {
      return '';
    }
    if (this.isPoidsLourdsCategory()) {
      return this.buildPoidsLourdsFallbackDescription();
    }
    if (this.isBtpChantierCategory()) {
      return this.buildBtpChantierFallbackDescription();
    }
    if (this.isMaterielAgricoleCategory()) {
      return this.buildMaterielAgricoleFallbackDescription();
    }
    if (this.isEquipementsVelosCategory()) {
      return this.buildEquipementsVelosFallbackDescription();
    }
    if (this.isVelosCategory()) {
      return this.buildVelosFallbackDescription();
    }
    const brand = this.formData['brand'] || '';
    const model = this.formData['model'] || '';
    const year = this.formData['year'] || '';
    const fuel = this.formData['fuel'] || '';
    const mileage = this.formData['mileage'] || '';
    const gearbox = this.formData['gearbox'] || '';
    const dinPower = this.formData['dinPower'] || '';
    const fiscalPower = this.formData['fiscalPower'] || '';
    const vehicleType = this.formData['vehicleType'] || '';
    const seats = this.formData['seats'] || '';
    const doors = this.formData['doors'] || '';
    const color = this.formData['color'] || '';
    const technicalControl = this.formData['technicalControl'] || '';
    const upholstery = this.formData['upholstery'];
    const equipment = this.formData['equipment'];
    const history = this.formData['history'];
    const cylindree = this.formData['cylindree'] || '';
    const motoType = this.formData['motoType'] || '';
    const license = this.formData['license'] || '';

    const isMoto = this.annonce.category.toLowerCase().includes('moto') || cylindree || motoType;

    let desc = '';
    if (isMoto) {
      desc = `Je vends ma ${brand} ${model}`;
      if (year) desc += ` de ${year}`;
      if (motoType) desc += `, une ${motoType} agile et puissante`;
      if (mileage) desc += ` avec seulement ${mileage} km au compteur`;
      desc += '.\n';
      if (brand) desc += `- Marque : ${brand}\n`;
      if (model) desc += `- Mod\u00e8le : ${model}\n`;
      if (year) desc += `- Ann\u00e9e : ${year}\n`;
      if (mileage) desc += `- Kilom\u00e9trage : ${mileage} km\n`;
      if (cylindree) desc += `- Cylindr\u00e9e : ${cylindree}\n`;
      if (motoType) desc += `- Type : ${motoType}\n`;
      if (color) desc += `- Couleur : ${color}\n`;
      if (license) desc += `- Permis : ${license}\n`;
      if (equipment && Array.isArray(equipment) && equipment.length) desc += `- \u00c9quipements : ${equipment.join(', ')}\n`;
    } else {
      desc = `Je vends mon ${brand} ${model}`;
      if (year) desc += ` de ${year}`;
      if (vehicleType) desc += `, un ${vehicleType} spacieux et confortable`;
      if (mileage) desc += ` avec seulement ${mileage} km au compteur`;
      desc += '.\n';
      if (brand) desc += `- Marque : ${brand}\n`;
      if (model) desc += `- Mod\u00e8le : ${model}\n`;
      if (year) desc += `- Ann\u00e9e : ${year}\n`;
      if (mileage) desc += `- Kilom\u00e9trage : ${mileage} km\n`;
      if (dinPower) desc += `- Motorisation : ${dinPower} Ch\n`;
      if (fuel) desc += `- Carburant : ${fuel}\n`;
      if (gearbox) desc += `- Bo\u00eete de vitesses : ${gearbox}\n`;
      if (color) desc += `- Couleur : ${color}\n`;
      if (vehicleType) desc += `- Type de v\u00e9hicule : ${vehicleType}\n`;
      if (seats) desc += `- Nombre de si\u00e8ges : ${seats}\n`;
      if (doors) desc += `- Nombre de portes : ${doors}\n`;
      if (fiscalPower) desc += `- Puissance fiscale : ${fiscalPower} CV\n`;
      if (technicalControl) desc += `- Contr\u00f4le technique : Valide jusqu'en ${technicalControl}\n`;
      if (upholstery && Array.isArray(upholstery) && upholstery.length) desc += `- Sellerie : ${upholstery.join(', ')}\n`;
      if (equipment && Array.isArray(equipment) && equipment.length) desc += `- \u00c9quipements : ${equipment.join(', ')}\n`;
      if (history && Array.isArray(history) && history.length) desc += `- Historique : ${history.join(', ')}\n`;
    }

    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations ou pour convenir d'un essai !`;
    return desc;
  }


  private buildAccTelephoneFallbackDescription(): string {
    const produit = this.getAtlProduitLabel(this.formData['atlProduit'] || '') || '';
    const marque  = this.getAtlMarqueLabel(this.formData['atlMarque']  || '') || '';
    const couleur = this.getAtlCouleurLabel(this.formData['atlCouleur'] || '') || '';
    const etat    = this.getAtlEtatLabel(this.formData['atlEtat']    || '') || '';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    desc += produit ? ' ' + produit : ' un accessoire t\u00e9l\u00e9phone';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (produit)  desc += '- Produit : ' + produit + '\n';
    if (marque)   desc += '- Marque : ' + marque + '\n';
    if (couleur)  desc += '- Couleur : ' + couleur + '\n';
    if (etat)     desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }
  private buildJeuxVideoFallbackDescription(): string {
    const marque  = this.getConMarqueLabel(this.formData['jvMarque'] || '') || '';
    const modele  = this.getConModeleLabel(this.formData['jvMarque'] || '', this.formData['jvModele'] || '') || '';
    const etat    = this.getConEtatLabel(this.formData['jvEtat'] || '') || '';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    if (modele && modele !== 'Autre') desc += ' ' + modele;
    else desc += ' un jeu vid\u00e9o / console';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (marque)  desc += '- Marque : ' + marque + '\n';
    if (modele && modele !== 'Autre') desc += '- Mod\u00e8le : ' + modele + '\n';
    if (etat)    desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildConsolesFallbackDescription(): string {
    const type    = this.formData['conType']                                  || '';
    const marque  = this.getConMarqueLabel(this.formData['conMarque']         || '') || '';
    const modele  = this.getConModeleLabel(this.formData['conMarque'] || '', this.formData['conModele'] || '') || '';
    const typeAcc = this.getConTypeAccessoireLabel(this.formData['conTypeAccessoire'] || '') || '';
    const couleur = this.getConCouleurLabel(this.formData['conCouleur'] || '') || '';
    const annee   = this.formData['conAnnee']   || '';
    const garantie= this.formData['conGarantie'] === 'true' || this.formData['conGarantie'] === true;
    const etat    = this.getConEtatLabel(this.formData['conEtat'] || '') || '';
    const isAcc   = type === 'accessoire';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    if (modele && modele !== 'Autre') desc += ' ' + modele;
    else if (isAcc && typeAcc) desc += ' ' + typeAcc;
    else desc += isAcc ? ' un accessoire console' : ' une console';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (type)    desc += '- Type : ' + (isAcc ? 'Accessoire' : 'Console') + '\n';
    if (marque)  desc += '- Marque : ' + marque + '\n';
    if (modele && modele !== 'Autre') desc += '- Mod\u00e8le : ' + modele + '\n';
    if (isAcc && typeAcc) desc += '- Type d\'accessoire : ' + typeAcc + '\n';
    if (couleur) desc += '- Couleur : ' + couleur + '\n';
    if (annee)   desc += '- Ann\u00e9e : ' + annee + '\n';
    if (garantie)desc += '- Sous garantie constructeur\n';
    if (etat)    desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildTelephoneFallbackDescription(): string {
    const produit  = this.getTelProduitLabel(this.formData['telProduit']   || '') || '';
    const marque   = this.getTelMarqueLabel(this.formData['telMarque']    || '') || '';
    const stockage = this.getTelStockageLabel(this.formData['telStockage'] || '') || '';
    const annee    = this.formData['telAnnee']   || '';
    const couleur  = this.getTelCouleurLabel(this.formData['telCouleur']  || '') || '';
    const garantie = this.formData['telGarantie'] === 'true' || this.formData['telGarantie'] === true;
    const etat     = this.getTelEtatLabel(this.formData['telEtat']        || '') || '';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    desc += produit ? ' ' + produit : ' un smartphone';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (produit)  desc += '- Produit : ' + produit + '\n';
    if (marque)   desc += '- Marque : ' + marque + '\n';
    if (stockage) desc += '- Stockage : ' + stockage + '\n';
    if (annee)    desc += '- Ann\u00e9e : ' + annee + '\n';
    if (couleur)  desc += '- Couleur : ' + couleur + '\n';
    if (garantie) desc += '- Sous garantie constructeur\n';
    if (etat)     desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildPhotoAudioVideoFallbackDescription(): string {
    const univers  = this.getPavUniversLabel(this.formData['pavUnivers']  || '') || '';
    const produit  = this.getPavProduitLabel(this.formData['pavProduit']  || '') || '';
    const marque   = this.getPavMarqueLabel(this.formData['pavMarque']    || '') || '';
    const annee    = this.formData['pavAnnee']   || '';
    const couleur  = this.getPavCouleurLabel(this.formData['pavCouleur']  || '') || '';
    const garantie = this.formData['pavGarantie'] === 'true' || this.formData['pavGarantie'] === true;
    const etat     = this.getPavEtatLabel(this.formData['pavEtat']        || '') || '';
    const item = produit || univers || 'un appareil';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    desc += ' ' + item;
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (univers)  desc += '- Univers : ' + univers + '\n';
    if (produit)  desc += '- Produit : ' + produit + '\n';
    if (marque)   desc += '- Marque : ' + marque + '\n';
    if (annee)    desc += '- Ann\u00e9e : ' + annee + '\n';
    if (couleur)  desc += '- Couleur : ' + couleur + '\n';
    if (garantie) desc += '- Sous garantie constructeur\n';
    if (etat)     desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildTablettesFallbackDescription(): string {
    const produit  = this.getTabProduitLabel(this.formData['tabProduit']   || '') || '';
    const marque   = this.getTabMarqueLabel(this.formData['tabMarque']    || '') || '';
    const ecran    = this.getTabEcranLabel(this.formData['tabEcran']      || '') || '';
    const stockage = this.getTabStockageLabel(this.formData['tabStockage'] || '') || '';
    const annee    = this.formData['tabAnnee']   || '';
    const couleur  = this.getTabCouleurLabel(this.formData['tabCouleur']  || '') || '';
    const garantie = this.formData['tabGarantie'] === 'true' || this.formData['tabGarantie'] === true;
    const etat     = this.getTabEtatLabel(this.formData['tabEtat']        || '') || '';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    desc += produit ? ' ' + produit : ' une tablette';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (produit)  desc += '- Produit : ' + produit + '\n';
    if (marque)   desc += '- Marque : ' + marque + '\n';
    if (ecran)    desc += '- Taille \u00e9cran : ' + ecran + '\n';
    if (stockage) desc += '- Stockage : ' + stockage + '\n';
    if (annee)    desc += '- Ann\u00e9e : ' + annee + '\n';
    if (couleur)  desc += '- Couleur : ' + couleur + '\n';
    if (garantie) desc += '- Sous garantie constructeur\n';
    if (etat)     desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildOrdinateursFallbackDescription(): string {
    const typeLabels: { [k: string]: string } = { fixe: 'Fixe', portable: 'Portable', unite_centrale: 'Unit\u00e9 centrale (seule)' };
    const marqueLabels: { [k: string]: string } = { apple: 'Apple', samsung: 'Samsung', hp: 'HP', dell: 'Dell', lenovo: 'Lenovo', microsoft: 'Microsoft', asus: 'Asus', acer: 'Acer', msi: 'MSI', autre: 'Autre' };
    const etatLabels: { [k: string]: string } = { neuf: '\u00c9tat neuf', tres_bon: 'Tr\u00e8s bon \u00e9tat', bon: 'Bon \u00e9tat', satisfaisant: '\u00c9tat satisfaisant', pieces: 'Pour pi\u00e8ces' };
    const type   = typeLabels[this.formData['pcType']   || ''] || this.formData['pcType']   || '';
    const marque = marqueLabels[this.formData['pcMarque'] || ''] || this.formData['pcMarque'] || '';
    const etat   = etatLabels[this.formData['pcEtat']   || ''] || this.formData['pcEtat']   || '';
    const ecran  = this.getPcEcranLabel(this.formData['pcEcran'] || '');
    const annee  = this.formData['pcAnnee'] || '';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    desc += type ? ' ' + type : ' un ordinateur';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (type)   desc += '- Type : ' + type + '\n';
    if (marque) desc += '- Marque : ' + marque + '\n';
    if (ecran)  desc += '- Taille \u00e9cran : ' + ecran + '\n';
    if (annee)  desc += '- Ann\u00e9e : ' + annee + '\n';
    if (etat)   desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildBureauFournituresFallbackDescription(): string {
    const title = this.annonce.title || '';
    let desc = title ? `Je vends ${title}` : 'Je vends du mat\u00e9riel de bureau';
    desc += '.\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

  private buildPoidsLourdsFallbackDescription(): string {
    const typeLabels: { [k: string]: string } = {
      camion: 'Camion', bus: 'Bus', tracteur_routier: 'Tracteur routier',
      remorque: 'Remorque', semi_remorque: 'Semi remorque',
      piece_accessoire: 'Pi\u00e8ce d\u00e9tach\u00e9e & accessoire', autres: 'Autres'
    };
    const raw       = this.formData['plType'] || '';
    const typeLabel = typeLabels[raw] || raw;

    let desc = 'Je vends';
    if (typeLabel) desc += ' ' + typeLabel;
    else desc += ' un poids lourd';
    desc += '.\n';
    if (typeLabel) desc += '- Type : ' + typeLabel + '\n';
    desc += '\nN\'h\u00e9sitez pas \u00e0 me contacter pour plus d\'informations !';
    return desc;
  }

  private buildBtpChantierFallbackDescription(): string {
    const typeLabels: { [k: string]: string } = {
      bulldozer: 'Bulldozer', chargeuse: 'Chargeuse', grues: 'Grues', pelle: 'Pelle',
      piece_accessoire: 'Pi\u00e8ce d\u00e9tach\u00e9e & accessoire', tombereau: 'Tombereau',
      tractopelle: 'Tractopelle', autres: 'Autres'
    };
    const rawType  = this.formData['btpType']  || '';
    const rawAnnee = this.formData['btpAnnee'] || '';
    const typeLabel  = typeLabels[rawType]  || rawType;
    const anneeLabel = rawAnnee === '1925_ou_avant' ? '1925 ou avant' : rawAnnee;

    let desc = 'Je vends';
    if (typeLabel) desc += ' ' + typeLabel;
    else desc += ' du mat\u00e9riel BTP';
    if (anneeLabel) desc += ' (ann\u00e9e ' + anneeLabel + ')';
    desc += '.\n';
    if (typeLabel)  desc += '- Type : ' + typeLabel + '\n';
    if (anneeLabel) desc += '- Ann\u00e9e mod\u00e8le : ' + anneeLabel + '\n';
    desc += '\nN\'h\u00e9sitez pas \u00e0 me contacter pour plus d\'informations !';
    return desc;
  }

  private buildMaterielAgricoleFallbackDescription(): string {
    const typeLabels: { [k: string]: string } = {
      broyeur_epareuse: 'Broyeur, épareuse', epandage: 'Epandage',
      elevage: 'Matériel d\'élevage', fenaison: 'Matériel de fenaison',
      recolte: 'Matériel de récolte', outils_sol: 'Outils du sol',
      piece_accessoire: 'Pièce détachée & accessoire', pulverisateur: 'Pulvérisateur',
      remorque_agricole: 'Remorque agricole', semoir: 'Semoir', autres: 'Autres'
    };
    const rawType  = this.formData['agriType']  || '';
    const rawAnnee = this.formData['agriAnnee'] || '';
    const typeLabel  = typeLabels[rawType]  || rawType;
    const anneeLabel = rawAnnee === '1925_ou_avant' ? '1925 ou avant' : rawAnnee;

    let desc = 'Je vends';
    if (typeLabel) desc += ' ' + typeLabel;
    else desc += ' du matériel agricole';
    if (anneeLabel) desc += ' (année ' + anneeLabel + ')';
    desc += '.\n';
    if (typeLabel)  desc += '- Type : ' + typeLabel + '\n';
    if (anneeLabel) desc += '- Année modèle : ' + anneeLabel + '\n';
    desc += '\nN\'hésitez pas à me contacter pour plus d\'informations !';
    return desc;
  }

  private buildEquipementsVelosFallbackDescription(): string {
    const univers = this.formData['eqvUnivers']   || '';
    const produit = this.formData['eqvProduit']   || '';
    const marque  = this.formData['eqvMarque']    || '';
    const taille  = this.formData['eqvTaille']    || '';
    const cond    = this.formData['eqvCondition'] || '';

    const produitLabels: { [k: string]: string } = {
      antivol: 'Antivol', bequille: 'B\u00e9quille', bidon_porte_bidon: 'Bidon et porte-bidon',
      casque: 'Casque', compteur_gps: 'Compteur et GPS v\u00e9lo', eclairage: '\u00c9clairage',
      gants: 'Gants de cyclisme', garde_boue: 'Garde-boue', guidon: 'Guidon',
      housse_transport: 'Housse de transport', lunettes_masque: 'Lunettes et masque',
      objets_reflechissants: 'Objets r\u00e9fl\u00e9chissants', outils_kit: 'Outils et Kit de r\u00e9paration',
      pompe: 'Pompe \u00e0 v\u00e9lo', porte_bagages: 'Porte-bagages et panier',
      racks_porte_velo: 'Racks et porte-v\u00e9lo', roues_chambres: 'Roues et chambres \u00e0 air',
      sacoche_bagagerie: 'Sacoche et bagagerie', selle: 'Selle', vetements_velo: 'V\u00eatements v\u00e9lo', autre: 'Autre'
    };
    const condLabels: { [k: string]: string } = {
      neuf: '\u00e9tat neuf', tres_bon: 'tr\u00e8s bon \u00e9tat',
      bon: 'bon \u00e9tat', satisfaisant: '\u00e9tat satisfaisant', pieces: 'pour pi\u00e8ces'
    };
    const marqueLabels: { [k: string]: string } = {
      bh: 'BH', bianchi: 'Bianchi', bmc: 'BMC', brompton: 'Brompton', cannondale: 'Cannondale',
      canyon: 'Canyon', cervelo: 'Cerv\u00e9lo', cube: 'Cube', decathlon_btwin: 'Decathlon / Btwin',
      elops: 'Elops', focus: 'Focus', gazelle: 'Gazelle', giant: 'Giant', gitane: 'Gitane',
      haibike: 'Haibike', kalkhoff: 'Kalkhoff', lapierre: 'Lapierre', look: 'Look',
      mc_sunn: 'MC / Sunn', merida: 'Merida', moustache: 'Moustache', nakamura: 'Nakamura',
      orbea: 'Orbea', peugeot_cycles: 'Peugeot Cycles', raleigh: 'Raleigh',
      riverside: 'Riverside', rockrider: 'Rockrider', scott: 'Scott', specialized: 'Specialized',
      trek: 'Trek', triban: 'Triban', van_rysel: 'Van Rysel', sans_marque: '', autre: ''
    };

    const produitLabel = produitLabels[produit] || produit;
    const condLabel    = condLabels[cond]        || cond;
    const marqueLabel  = marqueLabels[marque]    ?? marque;

    let desc = 'Je vends';
    if (marqueLabel) desc += ' ' + marqueLabel;
    if (produitLabel) desc += ' ' + produitLabel;
    else desc += ' un \u00e9quipement v\u00e9lo';
    if (condLabel) desc += ' en ' + condLabel;
    desc += '.\n';
    if (univers)     desc += '- Univers : ' + univers.charAt(0).toUpperCase() + univers.slice(1) + '\n';
    if (produitLabel) desc += '- Produit : ' + produitLabel + '\n';
    if (marqueLabel) desc += '- Marque : ' + marqueLabel + '\n';
    if (taille)      desc += '- Taille : ' + taille.toUpperCase() + '\n';
    if (condLabel)   desc += '- \u00c9tat : ' + condLabel.charAt(0).toUpperCase() + condLabel.slice(1) + '\n';
    desc += '\nN\'h\u00e9sitez pas \u00e0 me contacter pour plus d\'informations !';
    return desc;
  }

  private buildVelosFallbackDescription(): string {
    const univers  = this.formData['bikeUnivers']   || '';
    const type     = this.formData['bikeType']      || '';
    const size     = this.formData['bikeSize']      || '';
    const wheel    = this.formData['bikeWheelSize'] || '';
    const brand    = this.formData['bikeBrand']     || '';
    const color    = this.formData['bikeColor']     || '';
    const cond     = this.formData['bikeCondition'] || '';

    const typeLabels: { [k: string]: string } = {
      enfant: 'Enfant', vtt: 'VTT', loisirs_vtc: 'Vélo de loisirs / VTC',
      route: 'Vélo de route', bmx: 'BMX', electrique: 'Vélo électrique',
      pliant: 'Vélo pliant', ville: 'Vélo de ville', cargo: 'Vélo cargo',
      pignon_fixe: 'Pignon fixe', tandem: 'Tandem', hollandais: 'Vélo hollandais',
      fatbike: 'Fatbike', adolescent: 'Adolescent', triathlon: 'Vélo de triathlon', autre: 'Autre'
    };
    const condLabels: { [k: string]: string } = {
      neuf: 'état neuf', tres_bon: 'très bon état',
      bon: 'bon état', satisfaisant: 'état satisfaisant', pieces: 'pour pièces'
    };
    const wheelLabels: { [k: string]: string } = {
      '10': '10"', '12': '12"', '16': '16"', '18': '18"', '20': '20"',
      '22': '22"', '24': '24"', '26': '26"', '27_5': '27,5"', '28': '28"', '29': '29"'
    };
    const colorLabels: { [k: string]: string } = {
      beige: 'beige', blanc: 'blanc', bleu: 'bleu', gris: 'gris', jaune: 'jaune',
      marron: 'marron', multicolore: 'multicolore', noir: 'noir', orange: 'orange',
      rose: 'rose', rouge: 'rouge', vert: 'vert', violet: 'violet', autre: 'autre'
    };
    const brandLabels: { [k: string]: string } = {
      bh: 'BH', bianchi: 'Bianchi', bmc: 'BMC', brompton: 'Brompton', cannondale: 'Cannondale',
      canyon: 'Canyon', cervelo: 'Cervélo', cube: 'Cube', decathlon_btwin: 'Decathlon / Btwin',
      elops: 'Elops', focus: 'Focus', gazelle: 'Gazelle', giant: 'Giant', gitane: 'Gitane',
      haibike: 'Haibike', kalkhoff: 'Kalkhoff', lapierre: 'Lapierre', look: 'Look',
      mc_sunn: 'MC / Sunn', merida: 'Merida', moustache: 'Moustache', nakamura: 'Nakamura',
      orbea: 'Orbea', peugeot_cycles: 'Peugeot Cycles', raleigh: 'Raleigh',
      riverside: 'Riverside', rockrider: 'Rockrider', scott: 'Scott', specialized: 'Specialized',
      trek: 'Trek', triban: 'Triban', van_rysel: 'Van Rysel', sans_marque: '', autre: ''
    };

    const typeLabel  = typeLabels[type]   || type;
    const condLabel  = condLabels[cond]   || cond;
    const wheelLabel = wheelLabels[wheel] || wheel;
    const colorLabel = colorLabels[color] || color;
    const brandLabel = brandLabels[brand] ?? brand;

    let desc = 'Je vends mon v\u00e9lo';
    if (brandLabel) desc += ' ' + brandLabel;
    if (typeLabel)  desc += ' (' + typeLabel + ')';
    if (condLabel)  desc += ' en ' + condLabel;
    desc += '.\n';
    if (univers)    desc += '- Univers : ' + univers.charAt(0).toUpperCase() + univers.slice(1) + '\n';
    if (typeLabel)  desc += '- Type : ' + typeLabel + '\n';
    if (brandLabel) desc += '- Marque : ' + brandLabel + '\n';
    if (size)       desc += '- Taille cadre : ' + size.toUpperCase() + '\n';
    if (wheelLabel) desc += '- Taille de roue : ' + wheelLabel + '\n';
    if (colorLabel) desc += '- Couleur : ' + colorLabel.charAt(0).toUpperCase() + colorLabel.slice(1) + '\n';
    if (condLabel)  desc += '- \u00c9tat : ' + condLabel.charAt(0).toUpperCase() + condLabel.slice(1) + '\n';
    desc += '\nN\'h\u00e9sitez pas \u00e0 me contacter pour plus d\'informations ou pour convenir d\'un rendez-vous !';
    return desc;
  }

  carModels: { [brand: string]: { value: string; label: string }[] } = {
    peugeot: [{value:'108',label:'108'},{value:'208',label:'208'},{value:'308',label:'308'},{value:'408',label:'408'},{value:'508',label:'508'},{value:'2008',label:'2008'},{value:'3008',label:'3008'},{value:'5008',label:'5008'},{value:'rifter',label:'Rifter'},{value:'partner',label:'Partner'}],
    renault: [{value:'clio',label:'Clio'},{value:'megane',label:'Megane'},{value:'captur',label:'Captur'},{value:'kadjar',label:'Kadjar'},{value:'scenic',label:'Scenic'},{value:'talisman',label:'Talisman'},{value:'kangoo',label:'Kangoo'},{value:'twingo',label:'Twingo'},{value:'zoe',label:'Zoe'},{value:'arkana',label:'Arkana'},{value:'austral',label:'Austral'}],
    citroen: [{value:'c1',label:'C1'},{value:'c3',label:'C3'},{value:'c4',label:'C4'},{value:'c5_aircross',label:'C5 Aircross'},{value:'berlingo',label:'Berlingo'},{value:'ds3',label:'DS3'},{value:'ds4',label:'DS4'},{value:'ds7',label:'DS7'}],
    volkswagen: [{value:'polo',label:'Polo'},{value:'golf',label:'Golf'},{value:'tiguan',label:'Tiguan'},{value:'touran',label:'Touran'},{value:'passat',label:'Passat'},{value:'t_roc',label:'T-Roc'},{value:'t_cross',label:'T-Cross'},{value:'arteon',label:'Arteon'},{value:'id3',label:'ID.3'},{value:'id4',label:'ID.4'}],
    bmw: [{value:'serie1',label:'SÃ©rie 1'},{value:'serie2',label:'SÃ©rie 2'},{value:'serie3',label:'SÃ©rie 3'},{value:'serie4',label:'SÃ©rie 4'},{value:'serie5',label:'SÃ©rie 5'},{value:'x1',label:'X1'},{value:'x3',label:'X3'},{value:'x5',label:'X5'},{value:'x6',label:'X6'},{value:'ix',label:'iX'}],
    mercedes: [{value:'classe_a',label:'Classe A'},{value:'classe_b',label:'Classe B'},{value:'classe_c',label:'Classe C'},{value:'classe_e',label:'Classe E'},{value:'classe_s',label:'Classe S'},{value:'gla',label:'GLA'},{value:'glb',label:'GLB'},{value:'glc',label:'GLC'},{value:'gle',label:'GLE'},{value:'eqc',label:'EQC'}],
    audi: [{value:'a1',label:'A1'},{value:'a3',label:'A3'},{value:'a4',label:'A4'},{value:'a5',label:'A5'},{value:'a6',label:'A6'},{value:'q2',label:'Q2'},{value:'q3',label:'Q3'},{value:'q5',label:'Q5'},{value:'q7',label:'Q7'},{value:'e_tron',label:'e-tron'}],
    toyota: [{value:'yaris',label:'Yaris'},{value:'corolla',label:'Corolla'},{value:'c_hr',label:'C-HR'},{value:'rav4',label:'RAV4'},{value:'land_cruiser',label:'Land Cruiser'},{value:'hilux',label:'Hilux'},{value:'camry',label:'Camry'},{value:'aygo',label:'Aygo'}],
    hyundai: [{value:'i10',label:'i10'},{value:'i20',label:'i20'},{value:'i30',label:'i30'},{value:'tucson',label:'Tucson'},{value:'kona',label:'Kona'},{value:'santa_fe',label:'Santa Fe'},{value:'ioniq',label:'Ioniq'}],
    kia: [{value:'picanto',label:'Picanto'},{value:'rio',label:'Rio'},{value:'ceed',label:'Ceed'},{value:'sportage',label:'Sportage'},{value:'niro',label:'Niro'},{value:'sorento',label:'Sorento'},{value:'ev6',label:'EV6'}],
    fiat: [{value:'500',label:'500'},{value:'panda',label:'Panda'},{value:'tipo',label:'Tipo'},{value:'500x',label:'500X'},{value:'doblo',label:'Doblo'}],
    nissan: [{value:'micra',label:'Micra'},{value:'juke',label:'Juke'},{value:'qashqai',label:'Qashqai'},{value:'x_trail',label:'X-Trail'},{value:'leaf',label:'Leaf'},{value:'navara',label:'Navara'}],
    ford: [{value:'fiesta',label:'Fiesta'},{value:'focus',label:'Focus'},{value:'puma',label:'Puma'},{value:'kuga',label:'Kuga'},{value:'mustang',label:'Mustang'},{value:'ranger',label:'Ranger'}],
    opel: [{value:'corsa',label:'Corsa'},{value:'astra',label:'Astra'},{value:'mokka',label:'Mokka'},{value:'crossland',label:'Crossland'},{value:'grandland',label:'Grandland'}],
    dacia: [{value:'sandero',label:'Sandero'},{value:'duster',label:'Duster'},{value:'logan',label:'Logan'},{value:'jogger',label:'Jogger'},{value:'spring',label:'Spring'}],
    seat: [{value:'ibiza',label:'Ibiza'},{value:'leon',label:'Leon'},{value:'arona',label:'Arona'},{value:'ateca',label:'Ateca'},{value:'tarraco',label:'Tarraco'}],
    skoda: [{value:'fabia',label:'Fabia'},{value:'octavia',label:'Octavia'},{value:'kamiq',label:'Kamiq'},{value:'karoq',label:'Karoq'},{value:'kodiaq',label:'Kodiaq'},{value:'superb',label:'Superb'}],
    suzuki: [{value:'swift',label:'Swift'},{value:'vitara',label:'Vitara'},{value:'s_cross',label:'S-Cross'},{value:'jimny',label:'Jimny'},{value:'ignis',label:'Ignis'}],
    autre: [{value:'autre',label:'Autre modÃ¨le'}]
  };

  onAddressInput(fieldKey: string) {
    const value = this.formData[fieldKey];
    if (value && value.length >= 3) {
      this.addressSubject.next(value);
    } else {
      this.addressResults = [];
    }
  }

  loadPriceEstimate() {
    if (!this.selectedCategoryId) return;
    const payload = {
      categoryId: this.selectedCategoryId,
      brand: this.formData['brand'] || '',
      model: this.formData['model'] || ''
    };
    this.http.post<any>(`${this.apiUrl}/listings/price-estimate`, payload).subscribe({
      next: (data) => { this.priceEstimate = data; this.updatePriceGauge(); },
      error: () => { this.priceEstimate = null; }
    });
  }

  updatePriceGauge() {
    if (!this.priceEstimate) { this.priceGaugePosition = 50; this.priceRanges = []; return; }
    const min = this.priceEstimate.minPrice;
    const max = this.priceEstimate.maxPrice;

    // Compute 5 equal ranges
    const step = (max - min) / 5;
    this.priceRanges = [];
    for (let i = 0; i < 5; i++) {
      this.priceRanges.push({
        min: Math.round(min + step * i),
        max: Math.round(min + step * (i + 1))
      });
    }

    // Position indicator
    if (!this.formData['price']) { this.priceGaugePosition = 50; return; }
    const price = parseFloat(this.formData['price']);
    if (max <= min) { this.priceGaugePosition = 50; return; }
    const pct = ((price - min) / (max - min)) * 100;
    this.priceGaugePosition = Math.max(0, Math.min(100, pct));
  }

  selectAddressDynamic(result: any, fieldKey: string) {
    this.formData[fieldKey] = result.display_name;
    this.selectedAddress = result.display_name;
    this.addressResults = [];
    const lat = parseFloat(result.lat);
    const lon = parseFloat(result.lon);
    this.showMap(lat, lon);
  }

  selectAddress(result: any) {
    this.emploiForm.address = result.display_name;
    this.selectedAddress = result.display_name;
    this.addressResults = [];
    const lat = parseFloat(result.lat);
    const lon = parseFloat(result.lon);
    this.showMap(lat, lon);
  }

  clearMap() {
    this.selectedAddress = '';
    if (this.map) {
      this.map.remove();
      this.map = null;
      this.mapInitialized = false;
    }
  }

  private showMap(lat: number, lon: number) {
    setTimeout(() => {
      const container = document.getElementById('map');
      if (!container) return;

      if (this.map) {
        this.map.setView([lat, lon], 14);
        if (this.marker) this.marker.setLatLng([lat, lon]);
        else this.marker = L.marker([lat, lon]).addTo(this.map);
        this.map.invalidateSize({animate: false});
      } else {
        this.map = L.map(container, { scrollWheelZoom: true }).setView([lat, lon], 14);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap'
        }).addTo(this.map);
        this.marker = L.marker([lat, lon]).addTo(this.map);
        // Force multiple invalidateSize to ensure tiles load correctly
        setTimeout(() => { this.map!.invalidateSize({animate: false}); }, 100);
        setTimeout(() => { this.map!.invalidateSize({animate: false}); }, 400);
      }
    }, 200);
  }

  private normalizeStr(s: string): string {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  get isVehiculeCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('vehicules') || cat.includes('voiture') || cat.includes('moto');
  }

  draggedSlot: number | null = null;

  onDragStart(event: DragEvent, slot: number) {
    this.draggedSlot = slot;
    if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer) { event.dataTransfer.dropEffect = 'move'; }
  }

  onDrop(event: DragEvent, targetSlot: number) {
    event.preventDefault();
    if (this.draggedSlot !== null && this.draggedSlot !== targetSlot) {
      const temp = this.photos[this.draggedSlot];
      this.photos[this.draggedSlot] = this.photos[targetSlot] || '';
      this.photos[targetSlot] = temp;
      while (this.photos.length > 0 && this.photos[this.photos.length - 1] === '') { this.photos.pop(); }
    }
    this.draggedSlot = null;
  }

  getProgressPercent(): number {
    return (this.currentStep / this.getTotalSteps()) * 100;
  }

  isLastStep(): boolean {
    return this.currentStep === this.getTotalSteps();
  }

  nextStep() {
    if (!this.validateCurrentStep()) return;

    if (this.workflow && this.workflowSteps.length > 0) {
      if (this.currentStep === 1) {
        this.currentStep = 2;
      } else if (!this.isLastStep()) {
        this.currentStep++;
      }
    } else {
      if (this.currentStep === 1 && (this.isEmploiCategory() || this.isVehiculeCategory)) {
        if (this.isEmploiCategory()) {
          this.emploiForm.poste = this.annonce.title;
        }
        this.currentStep = 3;
      } else if (this.currentStep === 6 && this.isEmploiCategory()) {
        this.posteError = !this.emploiForm.poste.trim();
        this.experienceDescError = !this.emploiForm.experienceDesc.trim();
        if (this.posteError || this.experienceDescError) return;
        this.currentStep++;
      } else if (!this.isLastStep()) {
        this.currentStep++;
      }
    }
    this.saveState();
    this.onStepChanged();
  }

  prevStep() {
    if (this.workflow && this.workflowSteps.length > 0) {
      if (this.currentStep === 2) {
        this.resetForm();
      } else if (this.currentStep > 1) {
        this.currentStep--;
        this.saveState();
      }
    } else {
      if (this.currentStep === 3 && (this.isEmploiCategory() || this.isVehiculeCategory)) {
        this.resetForm();
      } else if (this.currentStep === 2) {
        this.resetForm();
      } else if (this.currentStep > 1) {
        this.currentStep--;
        this.saveState();
      }
    }
    this.onStepChanged();
  }

  private onStepChanged() {
    this.prefillDescriptionStep();

    if (this.workflow && this.workflowSteps.length > 0) {
      const idx = this.currentStep - 2; // workflowSteps[0] = currentStep 2
      const step = idx >= 0 && idx < this.workflowSteps.length ? this.workflowSteps[idx] : null;
      if (step?.stepKey === 'price') this.loadPriceEstimate();
      if (step?.stepKey === 'location') this.initLocationStep();
    }

    // Re-display map if returning to a location step with address already filled
    setTimeout(() => {
      const mapContainer = document.getElementById('map');
      if (!mapContainer) return;

      if (this.map) {
        this.map.remove();
        this.map = null;
        this.marker = null;
      }

      const address = this.formData['address'] || this.emploiForm.address;
      if (address && this.selectedAddress) {
        this.http.get<any[]>(`${this.apiUrl}/geocode/search?q=${encodeURIComponent(address)}&limit=1`)
          .subscribe(results => {
            if (results && results.length > 0) {
              this.showMap(parseFloat(results[0].lat), parseFloat(results[0].lon));
            }
          });
      }
    }, 300);
  }

  private initLocationStep() {
    // If address already filled, don't override
    if (this.formData['address'] && this.formData['address'].length > 3) return;

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(pos => {
        const { latitude, longitude } = pos.coords;
        this.http.get<any>(`${this.apiUrl}/geocode/reverse?lat=${latitude}&lon=${longitude}`)
          .subscribe(data => {
            if (data && data.address) {
              // Extract city name
              const city = data.address.city || data.address.town || data.address.village || data.address.municipality || '';
              const state = data.address.state || '';
              const locationText = city ? (state ? `${city}, ${state}` : city) : data.display_name;

              this.formData['address'] = locationText;
              this.selectedAddress = locationText;

              // Show map after a short delay to let the DOM render
              setTimeout(() => {
                this.showMap(latitude, longitude);
              }, 400);
            }
          });
      });
    }
  }

  isEmploiCategory(): boolean {
    return this.annonce.category.toLowerCase().includes('emploi');
  }

  isMotoCategory(): boolean {
    return this.annonce.category.toLowerCase().includes('moto');
  }

  stepHasField(step: WorkflowStep, fieldKey: string): boolean {
    return step.fields.some(f => f.fieldKey === fieldKey);
  }

  isImmobilierCategory(): boolean {
    if (this.isVehiculeCategory) return false;
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('immobilier') || cat.includes('immobili')
        || cat.includes('ventes') || cat.includes('locations')
        || cat.includes('location/') || cat.includes('neuf')
        || cat.includes('coloc');
  }

  isLocationCategory(): boolean {
    const cat = this.annonce.category.toLowerCase();
    return cat.includes('location') && !cat.includes('coloc');
  }

  isColocationCategory(): boolean {
    return this.annonce.category.toLowerCase().includes('coloc');
  }

  isVelosCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return (cat.includes('velo') || cat.includes('velos')) && !cat.includes('equipements');
  }

  isEquipementsVelosCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('equipements') && (cat.includes('velo') || cat.includes('velos'));
  }

  isMaterielAgricoleCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('materiel') && cat.includes('agri');
  }

  isBtpChantierCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('btp') || (cat.includes('chantier') && cat.includes('oeuvre'));
  }

  isPoidsLourdsCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('poids') && cat.includes('lourd');
  }

  isManutentionCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('manutention') || cat.includes('levage');
  }

  isEquipementIndustrielCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('industriel');
  }

  isRestaurantHotelCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('restaurant');
  }

  isBureauFournituresCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('materiel') && cat.includes('bureau');
  }

  isEquipementsCommercesCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('commerce') || cat.includes('marche');
  }

  isMaterielMedicalCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('medical') || cat.includes('medic');
  }

  isOrdinateursCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('ordinateur');
  }

  isAccInfoCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('accessoire') && cat.includes('informatique');
  }

  isConsolesCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('console') && !cat.includes('jeux');
  }

  isJeuxVideoCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('jeux') && cat.includes('video');
  }

  isTabletteCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('tablette') || cat.includes('liseuse');
  }

  isAccTelephoneCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('accessoire') && (cat.includes('telephone') || cat.includes('objet'));
  }

  getAtlProduitOptions(): { value: string; label: string }[] {
    return [
      {value:'coque_protection',  label:'Coque et protection'},
      {value:'chargeur_cable',    label:'Chargeur et c\u00e2ble'},
      {value:'ecouteurs_casque',  label:'\u00c9couteurs et casque'},
      {value:'batterie_externe',  label:'Batterie externe'},
      {value:'support_fixation',  label:'Support et fixation'},
      {value:'verre_trempe',      label:'Verre tremp\u00e9 et film de protection'},
      {value:'autre',             label:'Autre'}
    ];
  }

  getAtlMarqueOptions(): { value: string; label: string }[] {
    return [
      {value:'amazon',     label:'Amazon'},   {value:'anker',      label:'Anker'},
      {value:'apple',      label:'Apple'},    {value:'belkin',     label:'Belkin'},
      {value:'fitbit',     label:'Fitbit'},   {value:'garmin',     label:'Garmin'},
      {value:'kase',       label:'Kase'},     {value:'otterbox',   label:'OtterBox'},
      {value:'polar',      label:'Polar'},    {value:'rhinoshield', label:'RhinoShield'},
      {value:'samsung',    label:'Samsung'},  {value:'spigen',     label:'Spigen'},
      {value:'tuya',       label:'Tuya'},     {value:'autre',      label:'Autre'}
    ];
  }

  getAtlCouleurOptions() { return this.getTabCouleurOptions(); }
  getAtlEtatOptions()    { return this.getPcEtatOptions(); }
  getAtlProduitLabel(v: string) { return this.getAtlProduitOptions().find(o=>o.value===v)?.label ?? v; }
  getAtlMarqueLabel(v: string)  { return this.getAtlMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getAtlCouleurLabel(v: string) { return this.getTabCouleurOptions().find(o=>o.value===v)?.label ?? v; }
  getAtlEtatLabel(v: string)    { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }

  isTelephoneCategory(): boolean {
    if (this.isAccTelephoneCategory()) return false;
    const cat = this.normalizeStr(this.annonce.category);
    return cat.includes('telephone') || (cat.includes('objet') && cat.includes('connect'));
  }

  isPhotoAudioVideoCategory(): boolean {
    const cat = this.normalizeStr(this.annonce.category);
    return (cat.includes('photo') || cat.includes('audio') || cat.includes('video'))
      && !cat.includes('jeux') && !cat.includes('ordinateur') && !cat.includes('tablette');
  }

  getPcTypeOptions()    { return [{value:'fixe',label:'Fixe'},{value:'portable',label:'Portable'},{value:'unite_centrale',label:'Unit\u00e9 centrale (seule)'}]; }
  getPcUsageOptions()   { return [{value:'gaming',label:'Gaming'},{value:'polyvalent',label:'Polyvalent'},{value:'bureautique',label:'Bureautique'}]; }
  getPcMarqueOptions()  { return [{value:'apple',label:'Apple'},{value:'samsung',label:'Samsung'},{value:'hp',label:'HP'},{value:'dell',label:'Dell'},{value:'lenovo',label:'Lenovo'},{value:'microsoft',label:'Microsoft'},{value:'asus',label:'Asus'},{value:'acer',label:'Acer'},{value:'msi',label:'MSI'},{value:'autre',label:'Autre'}]; }
  getPcEtatOptions()    { return [{value:'neuf',label:'\u00c9tat neuf'},{value:'tres_bon',label:'Tr\u00e8s bon \u00e9tat'},{value:'bon',label:'Bon \u00e9tat'},{value:'satisfaisant',label:'\u00c9tat satisfaisant'},{value:'pieces',label:'Pour pi\u00e8ces'}]; }
  getPcUsageLabel(v: string)  { return this.getPcUsageOptions().find(o=>o.value===v)?.label ?? v; }
  getPcMarqueLabel(v: string) { return this.getPcMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getPcEtatLabel(v: string)   { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }
  getPcTypeField(): any { return { fieldKey: 'pcType', options: this.getPcTypeOptions(), isRequired: true, label: 'Type', fieldType: 'select', placeholder: '', helperText: '', defaultValue: '', suffix: '', maxLength: null, validationRegex: '', visibilityCondition: '', isActive: true, displayOrder: 1 }; }

  getAccProduitOptions(): { value: string; label: string }[] {
    return [
      {value:'carte_graphique',label:'Carte graphique'},{value:'carte_mere',label:'Carte m\u00e8re'},
      {value:'processeur',label:'Processeur'},{value:'refroidisseur',label:'Refroidisseur et ventilateur'},
      {value:'logiciel',label:'Logiciel'},{value:'ecran_moniteur',label:'\u00c9cran / moniteur'},
      {value:'clavier_souris',label:'Clavier et souris'},{value:'tapis_souris',label:'Tapis de souris'},
      {value:'imprimante_scanner',label:'Imprimante et scanner'},{value:'reseau_modem',label:'R\u00e9seau et modem'},
      {value:'webcam',label:'Webcam / cam\u00e9ra'},{value:'cable_adaptateur',label:'C\u00e2ble et adaptateur'},
      {value:'disque_dur',label:'Disque dur (SSD, HDD)'},{value:'lecteur',label:'Lecteur'},
      {value:'stockage_leger',label:'Stockage l\u00e9ger (cartes SD, disques, cl\u00e9s USB)'},
      {value:'hub_station',label:'Hub / station d\'accueil'},{value:'autre',label:'Autre'}
    ];
  }
  getAccMarqueOptions(): { value: string; label: string }[] {
    return [
      {value:'adobe',label:'Adobe'},{value:'amd',label:'AMD'},{value:'anker',label:'Anker'},
      {value:'apple',label:'Apple'},{value:'asus',label:'Asus'},{value:'belkin',label:'Belkin'},
      {value:'canon',label:'Canon'},{value:'corsair',label:'Corsair'},{value:'dell',label:'Dell'},
      {value:'hp',label:'HP'},{value:'intel',label:'Intel'},{value:'kingston',label:'Kingston'},
      {value:'lg',label:'LG'},{value:'logitech',label:'Logitech'},{value:'microsoft',label:'Microsoft'},
      {value:'msi',label:'MSI'},{value:'nvidia',label:'NVIDIA'},{value:'qnap',label:'QNAP'},
      {value:'razer',label:'Razer'},{value:'samsung',label:'Samsung'},{value:'sandisk',label:'SanDisk'},
      {value:'steelseries',label:'SteelSeries'},{value:'synology',label:'Synology'},
      {value:'ugreen',label:'Ugreen'},{value:'western_digital',label:'Western Digital'},{value:'autre',label:'Autre'}
    ];
  }
  getAccEtatOptions()    { return this.getPcEtatOptions(); }
  getAccProduitLabel(v: string) { return this.getAccProduitOptions().find(o=>o.value===v)?.label ?? v; }
  getAccMarqueLabel(v: string)  { return this.getAccMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getAccEtatLabel(v: string)    { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }

  // ── Consoles ─────────────────────────────────────────────────
  getConMarqueOptions(): { value: string; label: string }[] {
    return [
      {value:'sony',        label:'Sony'},        {value:'nintendo',    label:'Nintendo'},
      {value:'microsoft',   label:'Microsoft'},   {value:'sega',        label:'Sega'},
      {value:'neo_geo',     label:'Neo-Geo AES'}, {value:'amiga',       label:'Amiga'},
      {value:'atari',       label:'Atari'},        {value:'amstrad',     label:'Amstrad'},
      {value:'retro_autre', label:'Autre constructeur retrogaming'}, {value:'autre', label:'Autre'}
    ];
  }

  getConModeleOptions(marque: string): { value: string; label: string }[] {
    const models: { [k: string]: { value: string; label: string }[] } = {
      sony: [
        {value:'ps5',label:'PS5'},{value:'ps5_slim',label:'PS5 Slim'},{value:'ps5_pro',label:'PS5 Pro'},
        {value:'ps4',label:'PS4'},{value:'ps4_slim',label:'PS4 Slim'},{value:'ps4_pro',label:'PS4 Pro'},
        {value:'ps3',label:'PS3'},{value:'ps3_slim',label:'PS3 Slim'},{value:'ps2',label:'PS2'},
        {value:'ps2_slim',label:'PS2 Slim'},{value:'ps1',label:'PS1'},{value:'ps_vita',label:'PS VITA'},
        {value:'psp',label:'PSP'},{value:'ps_classic',label:'PlayStation Classic'},{value:'autre',label:'Autre'}
      ],
      nintendo: [
        {value:'2ds',label:'2DS'},{value:'3ds',label:'3DS'},{value:'3ds_xl',label:'3DS XL'},
        {value:'nes_mini',label:'Classic NES Mini'},{value:'snes_mini',label:'Classic SNES Mini'},
        {value:'ds',label:'DS'},{value:'ds_lite',label:'DS Lite'},{value:'dsi',label:'DSi'},
        {value:'dsi_xl',label:'DSi XL'},{value:'game_boy',label:'Game Boy'},
        {value:'game_boy_color',label:'Game Boy Color'},{value:'game_boy_advance',label:'Game Boy Advance'},
        {value:'gamecube',label:'Game cube'},{value:'n64',label:'N64'},{value:'nes',label:'NES'},
        {value:'new_2ds_xl',label:'New 2DS XL'},{value:'new_3ds',label:'New 3DS'},
        {value:'new_3ds_xl',label:'New 3DS XL'},{value:'snes',label:'Super Nintendo SNES'},
        {value:'switch',label:'Switch'},{value:'switch_oled',label:'Switch Oled'},
        {value:'switch_lite',label:'Switch Lite'},{value:'switch_2',label:'Switch 2'},
        {value:'wii',label:'Wii'},{value:'wii_u',label:'Wii U'},{value:'autre',label:'Autre'}
      ],
      microsoft: [
        {value:'xbox_series_x',label:'Xbox Series X'},{value:'xbox_series_s',label:'Xbox Series S'},
        {value:'xbox_one',label:'Xbox One'},{value:'xbox_360',label:'Xbox 360'},
        {value:'xbox',label:'Xbox'},{value:'autre',label:'Autre'}
      ],
      sega: [
        {value:'sg1000',label:'SG-1000'},{value:'master_system',label:'Master System'},
        {value:'master_system_2',label:'Master System II'},{value:'game_gear',label:'Game Gear'},
        {value:'mega_drive',label:'Mega Drive / Genesis'},{value:'mega_drive_2',label:'Mega Drive II'},
        {value:'mega_cd',label:'Mega-CD'},{value:'32x',label:'32X'},
        {value:'mega_drive_mini',label:'Mega Drive Mini'},{value:'mega_drive_mini_2',label:'Mega Drive Mini 2'},
        {value:'saturn',label:'Saturn'},{value:'dreamcast',label:'Dreamcast'},{value:'autre',label:'Autre'}
      ],
      neo_geo: [
        {value:'neo_geo_aes',label:'Neo-Geo AES (version salon standard)'},
        {value:'neo_geo_aes_jp',label:'Neo-Geo AES JP (version japonaise)'},
        {value:'neo_geo_aes_us',label:'Neo-Geo AES US (version am\u00e9ricaine)'},
        {value:'neo_geo_aes_eu',label:'Neo-Geo AES EU (version europ\u00e9enne)'},
        {value:'neo_geo_cd',label:'Neo-Geo CD (mod\u00e8le \u00e0 chargement par le dessus / Top-Loader)'},
        {value:'neo_geo_cd_front',label:'Neo-Geo CD Front-Loader (mod\u00e8le \u00e0 tiroir frontal)'},
        {value:'neo_geo_cdz',label:'Neo-Geo CDZ (version japonaise \u00e0 lecteur CD plus rapide)'},
        {value:'neo_geo_pocket',label:'Neo-Geo Pocket'},{value:'neo_geo_pocket_color',label:'Neo-Geo Pocket Color'},
        {value:'neo_geo_x',label:'Neo-Geo X'},{value:'neo_geo_mini',label:'Neo-Geo Mini'},{value:'autre',label:'Autre'}
      ],
      amiga: [
        {value:'amiga_600',label:'600'},{value:'amiga_2000',label:'2000'},{value:'amiga_3000',label:'3000'},
        {value:'amiga_4000',label:'4000'},{value:'amiga_4000t',label:'4000T'},
        {value:'amiga_cd32',label:'CD 32'},{value:'autre',label:'Autre'}
      ],
      atari: [
        {value:'atari_2600',label:'Atari 2600'},{value:'atari_5200',label:'Atari 5200'},
        {value:'atari_7800',label:'Atari 7800'},{value:'atari_jaguar',label:'Atari Jaguar'},
        {value:'atari_jaguar_cd',label:'Atari Jaguar CD'},{value:'atari_lynx',label:'Atari Lynx'},
        {value:'atari_lynx_2',label:'Atari Lynx II'},{value:'atari_xegs',label:'Atari XEGS'},
        {value:'flashback',label:'Flashback'},{value:'game_brain',label:'Game Brain'},
        {value:'stunt_cycle',label:'Stunt Cycle'},{value:'vcs',label:'VCS'},
        {value:'video_pinball',label:'Video Pinball'},{value:'autre',label:'Autre'}
      ],
      amstrad: [
        {value:'amstrad_6128',label:'Amstrad 6128'},{value:'amstrad_6128_plus',label:'Amstrad 6128 Plus'},
        {value:'amstrad_gx4000',label:'Amstrad GX4000'},{value:'autre',label:'Autre'}
      ],
      retro_autre: [
        {value:'anbernic',label:'Anbernic'},{value:'commodore_64',label:'Commodore 64'},{value:'autre',label:'Autre'}
      ],
      autre: [{value:'autre',label:'Autre'}]
    };
    return models[marque] || [{value:'autre',label:'Autre'}];
  }

  getConTypeAccessoireOptions(): { value: string; label: string }[] {
    return [
      {value:'casque_vr',             label:'Casque VR et cam\u00e9ra'},
      {value:'casque_gaming',         label:'Casque gaming'},
      {value:'manette',               label:'Manette et contr\u00f4leur'},
      {value:'volant_pedalier',        label:'Volant et p\u00e9dalier'},
      {value:'support_station',        label:'Support et station'},
      {value:'cable_batterie',         label:'C\u00e2ble, batterie et chargeur'},
      {value:'housse_protection',      label:'Housse et protection'},
      {value:'accessoires_specifiques',label:'Accessoires sp\u00e9cifiques (guitare, pistolet, balance ...)'},
      {value:'autre',                  label:'Autre'}
    ];
  }

  getConCouleurOptions() { return this.getTabCouleurOptions(); }
  getConMarqueLabel(v: string)                        { return this.getConMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getConModeleLabel(marque: string, v: string)        { return this.getConModeleOptions(marque).find(o=>o.value===v)?.label ?? v; }
  getConTypeAccessoireLabel(v: string)                { return this.getConTypeAccessoireOptions().find(o=>o.value===v)?.label ?? v; }
  getConCouleurLabel(v: string)                       { return this.getConCouleurOptions().find(o=>o.value===v)?.label ?? v; }
  getConEtatLabel(v: string)                          { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }

  getTabProduitOptions(): { value: string; label: string }[] {
    return [
      { value: 'tablette', label: 'Tablette' },
      { value: 'liseuse',  label: 'Liseuse' }
    ];
  }
  getTabMarqueOptions(): { value: string; label: string }[] {
    return [
      { value: 'apple',     label: 'Apple' },
      { value: 'samsung',   label: 'Samsung' },
      { value: 'lenovo',    label: 'Lenovo' },
      { value: 'huawei',    label: 'Huawei' },
      { value: 'microsoft', label: 'Microsoft' },
      { value: 'xiaomi',    label: 'Xiaomi' },
      { value: 'autre',     label: 'Autre' }
    ];
  }
  getTabEcranOptions(): { value: string; label: string }[] {
    return [
      { value: 'jusqu_7', label: 'Jusqu\'à 7" (18cm)' },
      { value: '8_10',    label: '8 à 10" (20cm à 25cm)' },
      { value: '11_12',   label: '11 à 12" (28cm à 30cm)' },
      { value: '13plus',  label: '13" (33cm) et plus' }
    ];
  }
  getTabStockageOptions(): { value: string; label: string }[] {
    return [
      { value: '8go',       label: '8 Go' },
      { value: '16go',      label: '16 Go' },
      { value: '32go',      label: '32 Go' },
      { value: '64go',      label: '64 Go' },
      { value: '128go',     label: '128 Go' },
      { value: '256go',     label: '256 Go' },
      { value: '512go',     label: '512 Go' },
      { value: 'plus_512go', label: '+ de 512 Go' }
    ];
  }
  getTabCouleurOptions(): { value: string; label: string }[] {
    return [
      { value: 'argent',     label: 'Argent / Silver' },
      { value: 'blanc',      label: 'Blanc' },
      { value: 'bleu',       label: 'Bleu' },
      { value: 'gris',       label: 'Gris' },
      { value: 'jaune',      label: 'Jaune' },
      { value: 'marron',     label: 'Marron' },
      { value: 'noir',       label: 'Noir' },
      { value: 'or',         label: 'Or' },
      { value: 'or_rose',    label: 'Or rose' },
      { value: 'orange',     label: 'Orange' },
      { value: 'rose',       label: 'Rose' },
      { value: 'rouge',      label: 'Rouge' },
      { value: 'vert',       label: 'Vert' },
      { value: 'violet',     label: 'Violet' },
      { value: 'autre',      label: 'Autre' },
      { value: 'multicolore', label: 'Multicolore' }
    ];
  }
  getTabEtatOptions()    { return this.getPcEtatOptions(); }
  getTabProduitLabel(v: string) { return this.getTabProduitOptions().find(o=>o.value===v)?.label ?? v; }
  getTabMarqueLabel(v: string)  { return this.getTabMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getTabEcranLabel(v: string)   { return this.getTabEcranOptions().find(o=>o.value===v)?.label ?? v; }
  getTabStockageLabel(v: string){ return this.getTabStockageOptions().find(o=>o.value===v)?.label ?? v; }
  getTabCouleurLabel(v: string) { return this.getTabCouleurOptions().find(o=>o.value===v)?.label ?? v; }
  getTabEtatLabel(v: string)    { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }

  getTelProduitOptions(): { value: string; label: string }[] {
    return [
      { value: 'smartphone',        label: 'Smartphone' },
      { value: 'telephone_fixe',    label: 'T\u00e9l\u00e9phone fixe' },
      { value: 'montre_connectee',  label: 'Montre connect\u00e9e' },
      { value: 'gps_balise',        label: 'GPS et balise (AirTag, SmarTag)' },
      { value: 'bracelet_connecte', label: 'Bracelet connect\u00e9' },
      { value: 'assistant_vocal',   label: 'Assistant vocal' },
      { value: 'domotique',         label: 'Domotique' },
      { value: 'autres',            label: 'Autres' }
    ];
  }
  getTelMarqueOptions(): { value: string; label: string }[] {
    return [
      { value: 'apple',      label: 'Apple' },
      { value: 'huawei',     label: 'Huawei' },
      { value: 'samsung',    label: 'Samsung' },
      { value: 'xiaomi',     label: 'Xiaomi' },
      { value: 'alcatel',    label: 'Alcatel' },
      { value: 'archos',     label: 'Archos' },
      { value: 'asus',       label: 'Asus' },
      { value: 'blackberry', label: 'Blackberry' },
      { value: 'fairphone',  label: 'Fairphone' },
      { value: 'google',     label: 'Google' },
      { value: 'honor',      label: 'Honor' },
      { value: 'htc',        label: 'HTC' },
      { value: 'lenovo',     label: 'Lenovo' },
      { value: 'lg',         label: 'LG' },
      { value: 'microsoft',  label: 'Microsoft' },
      { value: 'mobiwire',   label: 'Mobiwire' },
      { value: 'motorola',   label: 'Motorola' },
      { value: 'nokia',      label: 'Nokia' },
      { value: 'oneplus',    label: 'One plus' },
      { value: 'oppo',       label: 'Oppo' },
      { value: 'sony',       label: 'Sony' },
      { value: 'wiko',       label: 'Wiko' },
      { value: 'zte',        label: 'ZTE' },
      { value: 'autre',      label: 'Autre' }
    ];
  }
  getTelCouleurOptions(): { value: string; label: string }[] { return this.getTabCouleurOptions(); }
  getTelStockageOptions(): { value: string; label: string }[] { return this.getTabStockageOptions(); }
  getTelEtatOptions()    { return this.getPcEtatOptions(); }
  getTelProduitLabel(v: string)  { return this.getTelProduitOptions().find(o=>o.value===v)?.label ?? v; }
  getTelMarqueLabel(v: string)   { return this.getTelMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getTelCouleurLabel(v: string)  { return this.getTabCouleurOptions().find(o=>o.value===v)?.label ?? v; }
  getTelStockageLabel(v: string) { return this.getTabStockageOptions().find(o=>o.value===v)?.label ?? v; }
  getTelEtatLabel(v: string)     { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }

  // ── Photo, Audio, Vidéo ──────────────────────────────────────
  getPavUniversOptions(): { value: string; label: string }[] {
    return [
      { value: 'photo_camera', label: 'Appareil photo et cam\u00e9ra' },
      { value: 'audio',        label: 'Audio' },
      { value: 'video',        label: 'Vid\u00e9o' },
      { value: 'accessoires',  label: 'Accessoires' }
    ];
  }
  getPavProduitOptions(): { value: string; label: string }[] {
    const univers = this.formData['pavUnivers'] || '';
    const all: { value: string; label: string; group: string }[] = [
      { value: 'appareil_photo',     label: 'Appareil photo',                    group: 'photo_camera' },
      { value: 'objectifs_lentilles',label: 'Objectifs et Lentilles',            group: 'photo_camera' },
      { value: 'accessoires_photo',  label: 'Accessoires photos',                group: 'photo_camera' },
      { value: 'camera',             label: 'Cam\u00e9ra',                       group: 'photo_camera' },
      { value: 'drone',              label: 'Drone',                             group: 'photo_camera' },
      { value: 'autres_photo',       label: 'Autres',                            group: 'photo_camera' },
      { value: 'chaine_hifi',        label: 'Cha\u00eene HIFI',                  group: 'audio' },
      { value: 'enceintes',          label: 'Enceintes',                         group: 'audio' },
      { value: 'ampli_hifi',         label: 'Ampli HIFI',                        group: 'audio' },
      { value: 'casque',             label: 'Casque',                            group: 'audio' },
      { value: 'ecouteurs',          label: 'Ecouteurs',                         group: 'audio' },
      { value: 'platine_vinyle',     label: 'Platine vinyle et tourne disque',   group: 'audio' },
      { value: 'radio_reveil',       label: 'Radio r\u00e9veil',                 group: 'audio' },
      { value: 'lecteur_cd_dvd',     label: 'Lecteur CD / DVD',                  group: 'audio' },
      { value: 'autres_audio',       label: 'Autres',                            group: 'audio' },
      { value: 'television',         label: 'T\u00e9l\u00e9vision',              group: 'video' },
      { value: 'videoprojecteur',    label: 'Vid\u00e9oprojecteur',              group: 'video' },
      { value: 'decodeur_tv',        label: 'D\u00e9codeur et boitier TV connect\u00e9', group: 'video' },
      { value: 'autres_video',       label: 'Autres',                            group: 'video' },
      { value: 'accessoire',         label: 'Accessoire',                        group: 'accessoires' },
      { value: 'cable_adaptateur',   label: 'C\u00e2ble et adaptateur',          group: 'accessoires' },
      { value: 'autres_acc',         label: 'Autres',                            group: 'accessoires' }
    ];
    if (!univers) return all;
    return all.filter(o => o.group === univers);
  }
  getPavMarqueOptions(): { value: string; label: string }[] {
    return [
      { value: 'apple',          label: 'Apple' },
      { value: 'audio_technica', label: 'Audio-Technica' },
      { value: 'bang_olufsen',   label: 'Bang & Olufsen' },
      { value: 'beats',          label: 'Beats' },
      { value: 'benq',           label: 'Benq' },
      { value: 'bose',           label: 'Bose' },
      { value: 'canon',          label: 'Canon' },
      { value: 'denon',          label: 'Denon' },
      { value: 'devialet',       label: 'Devialet' },
      { value: 'dji',            label: 'DJI' },
      { value: 'epson',          label: 'Epson' },
      { value: 'fujifilm',       label: 'Fujifilm' },
      { value: 'gopro',          label: 'GoPro' },
      { value: 'harman_kardon',  label: 'Harman Kardon' },
      { value: 'hisense',        label: 'Hisense' },
      { value: 'jabra',          label: 'Jabra' },
      { value: 'jbl',            label: 'JBL' },
      { value: 'jvc',            label: 'JVC' },
      { value: 'kodak',          label: 'Kodak' },
      { value: 'leica',          label: 'Leica' },
      { value: 'lg',             label: 'LG' },
      { value: 'marantz',        label: 'Marantz' },
      { value: 'marshall',       label: 'Marshall' },
      { value: 'nikon',          label: 'Nikon' },
      { value: 'olympus',        label: 'Olympus' },
      { value: 'panasonic',      label: 'Panasonic' },
      { value: 'parrot',         label: 'Parrot' },
      { value: 'pentax',         label: 'Pentax' },
      { value: 'philips',        label: 'Philips' },
      { value: 'pioneer',        label: 'Pioneer' },
      { value: 'polaroid',       label: 'Polaroid' },
      { value: 'samsung',        label: 'Samsung' },
      { value: 'sennheiser',     label: 'Sennheiser' },
      { value: 'sharp',          label: 'Sharp' },
      { value: 'sonos',          label: 'Sonos' },
      { value: 'sony',           label: 'Sony' },
      { value: 'tcl',            label: 'TCL' },
      { value: 'technics',       label: 'Technics' },
      { value: 'toshiba',        label: 'Toshiba' },
      { value: 'ultimate_ears',  label: 'Ultimate Ears (UE)' },
      { value: 'yamaha',         label: 'Yamaha' },
      { value: 'autre',          label: 'Autre' }
    ];
  }
  getPavCouleurOptions(): { value: string; label: string }[] { return this.getTabCouleurOptions(); }
  getPavEtatOptions()    { return this.getPcEtatOptions(); }
  getPavUniversLabel(v: string)  { return this.getPavUniversOptions().find(o=>o.value===v)?.label ?? v; }
  getPavProduitLabel(v: string)  {
    const all = this.getPavProduitOptions();
    // search without filter
    const univers = this.formData['pavUnivers'];
    const saved = this.formData['pavUnivers'];
    this.formData['pavUnivers'] = '';
    const allOpts = this.getPavProduitOptions();
    this.formData['pavUnivers'] = saved;
    return allOpts.find(o=>o.value===v)?.label ?? v;
  }
  getPavMarqueLabel(v: string)   { return this.getPavMarqueOptions().find(o=>o.value===v)?.label ?? v; }
  getPavCouleurLabel(v: string)  { return this.getTabCouleurOptions().find(o=>o.value===v)?.label ?? v; }
  getPavEtatLabel(v: string)     { return this.getPcEtatOptions().find(o=>o.value===v)?.label ?? v; }

  triggerPcPhotoInput() {
    const input = document.getElementById('pc-photo-input') as HTMLInputElement;
    if (input) input.click();
  }

  onPcPhotosSelected(event: any) {
    const files: FileList = event.target.files;
    const remaining = 20 - this.photos.length;
    for (let i = 0; i < files.length && i < remaining; i++) {
      this.readAndNormalizeImage(files[i], (dataUrl) => { this.photos.push(dataUrl); });
    }
    event.target.value = '';
  }

  getPcEcranOptions(): { value: string; label: string }[] {
    const type = this.formData['pcType'] || '';
    if (type === 'fixe') return [
      { value: 'fixe_24',    label: 'Jusqu\u0027\u00e0 24" (60cm)' },
      { value: 'fixe_24_26', label: '24 \u00e0 26" (60 \u00e0 66cm)' },
      { value: 'fixe_26_28', label: '26 \u00e0 28" (66 \u00e0 71cm)' },
      { value: 'fixe_28_30', label: '28 \u00e0 30" (71 \u00e0 76cm)' },
      { value: 'fixe_31plus', label: '31" (80cm) et plus' }
    ];
    if (type === 'portable') return [
      { value: 'port_12',    label: 'Jusqu\u0027\u00e0 12" (32cm)' },
      { value: 'port_12_14', label: '12 \u00e0 14" (33cm \u00e0 37cm)' },
      { value: 'port_15_16', label: '15 \u00e0 16" (38cm \u00e0 42cm)' },
      { value: 'port_17plus', label: '17" (43cm) et plus' }
    ];
    return [];
  }

  getPcEcranLabel(value: string): string {
    return this.getPcEcranOptions().find(o => o.value === value)?.label ?? value;
  }

  getPropertyTypeIcon(value: string): string {
    const icons: { [key: string]: string } = {
      maison:      'fa-solid fa-house',
      appartement: 'fa-solid fa-building',
      terrain:     'fa-solid fa-mountain-sun',
      parking:     'fa-solid fa-square-parking',
      autre:       'fa-solid fa-ellipsis'
    };
    return icons[value] ?? 'fa-solid fa-home';
  }

  selectPropertyType(type: string) {
    // Reset all fields that depend on propertyType when type changes
    if (this.formData['propertyType'] !== type) {
      const conditionalFields = [
        'surface', 'rooms', 'bedrooms', 'bathrooms', 'cuisine', 'furnished', 'levels',
        'constructionYear', 'condition',
        'floor', 'totalFloors', 'elevator',
        'roomType', 'roommatesCount', 'smokingPolicy', 'petsAllowed', 'heatingType',
        'propertyNature', 'terrainNature', 'parkingNature', 'features',
        'landSurface', 'parking', 'heatingMode', 'exterior', 'exposure', 'availableFrom'
      ];
      conditionalFields.forEach(key => {
        this.formData[key] = '';
        this.fieldErrors[key] = false;
      });
    }
    this.formData['propertyType'] = type;
    this.fieldErrors['propertyType'] = false;
  }

  onYearInput(fieldKey: string) {
    // Keep only digits, max 4 characters
    let val = (this.formData[fieldKey] || '').replace(/[^0-9]/g, '');
    if (val.length > 4) val = val.substring(0, 4);
    this.formData[fieldKey] = val;
  }

  onPhoneInput(fieldKey: string) {
    // Keep only digits, format as XX XXX XXX (8 digits Tunisian)
    let digits = (this.formData[fieldKey] || '').replace(/\D/g, '').substring(0, 8);
    this.formData[fieldKey] = this.formatTunisianPhone(digits);
  }

  onPhoneInputLegacy() {
    let digits = (this.contactForm.phone || '').replace(/\D/g, '').substring(0, 8);
    this.contactForm.phone = this.formatTunisianPhone(digits);
  }

  private formatTunisianPhone(digits: string): string {
    // Format: XX XXX XXX
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
  }

  onQuitClick(event: Event) {
    event.preventDefault();
    if (this.currentStep > 1) {
      this.showQuitModal = true;
    } else {
      this.router.navigate(['/']);
    }
  }

  quitWithoutSaving() {
    this.showQuitModal = false;
    sessionStorage.removeItem('deposer_step');
    sessionStorage.removeItem('deposer_data');
    this.router.navigate(['/']);
  }

  saveDraft() {
    this.savingDraft = true;
    const payload: any = {
      title: this.annonce.title || this.formData['description'] || 'Brouillon',
      categoryId: this.selectedCategoryId || 0,
      adType: this.annonce.adType || 'Brouillon',
      description: this.formData['annonce_description'] || this.annonce.description || '',
      price: this.formData['price'] || this.annonce.price || 0,
      condition: this.annonce.condition || '',
      location: this.formData['address'] || this.annonce.location || '',
      phone: this.formData['phone'] || this.contactForm.phone || '',
      email: this.formData['email'] || this.contactForm.email || '',
      hidePhone: false,
      status: 'draft',
      currentStep: this.currentStep,
      extraData: this.workflow ? this.formData : { ...this.emploiForm }
    };

    this.http.post<any>(`${this.apiUrl}/listings/draft`, payload).subscribe({
      next: () => {
        this.savingDraft = false;
        this.showQuitModal = false;
        sessionStorage.removeItem('deposer_step');
        sessionStorage.removeItem('deposer_data');
        this.router.navigate(['/']);
      },
      error: () => {
        this.savingDraft = false;
        alert('Erreur lors de l\'enregistrement du brouillon.');
      }
    });
  }

  submit() {
    this.submitting = true;
    const resolvedTitle = this.isImmobilierCategory() ? (this.formData['description'] || this.annonce.title || '').trim() : this.annonce.title;
    const resolvedCondition = this.formData['condition'] || this.annonce.condition || '';
    const resolvedPrice = this.formData['monthlyRent'] || this.formData['price'] || this.annonce.price || this.formData['salary'] || 0;
    const resolvedPhone = (this.formData['phone'] || this.contactForm.phone || '').toString().replace(/\s/g, '');
    const resolvedEmail = this.formData['email'] || this.contactForm.email || '';
    const resolvedHidePhone = this.formData['hidePhone'] === 'true' || this.formData['hidePhone'] === true || this.contactForm.hidePhone;
    const payload: any = {
      title:      resolvedTitle,
      categoryId: this.selectedCategoryId,
      adType:     this.annonce.adType || '',
      description: this.formData['annonce_description'] || this.annonce.description || this.formData['experienceDesc'] || '',
      price:     resolvedPrice,
      condition: resolvedCondition,
      location:  this.formData['address'] || this.annonce.location || this.emploiForm.address || '',
      phone:     resolvedPhone,
      email:     resolvedEmail,
      hidePhone: resolvedHidePhone,
      extraData: this.workflow ? this.formData : { ...this.emploiForm, contactPhone: this.contactForm.phone, contactEmail: this.contactForm.email }
    };
    this.http.post<any>(`${this.apiUrl}/listings`, payload).subscribe({
      next: (res) => {
        const listingId = res.id;
        this.submittedAnnonceId = listingId;
        const validPhotos = this.photos.filter(p => p && p.startsWith('data:'));
        if (validPhotos.length === 0) { this.onSubmitComplete(); return; }
        this.uploadPhotosAndAssign(listingId, validPhotos);
      },
      error: () => { this.submitting = false; alert('Une erreur est survenue. Veuillez reessayer.'); }
    });
  }

  private uploadPhotosAndAssign(listingId: number, photos: string[]) {
    const uploadPromises = photos.map(dataUrl => {
      const blob = this.dataUrlToBlob(dataUrl);
      const fd = new FormData();
      fd.append('file', blob, 'photo.jpg');
      return this.http.post<any>(`${this.apiUrl}/media/upload`, fd)
        .toPromise()
        .catch(() => null);
    });
    Promise.all(uploadPromises).then(results => {
      const mediaIds = results.filter((r: any) => r?.mediaId).map((r: any) => r.mediaId);
      if (mediaIds.length === 0) { this.onSubmitComplete(); return; }
      this.http.post(`${this.apiUrl}/media/assign`, { listingId: Number(listingId), mediaIds }).subscribe({
        next: () => this.onSubmitComplete(),
        error: (err) => { console.error('assign error', err?.error); this.onSubmitComplete(); }
      });
    });
  }

  private dataUrlToBlob(dataUrl: string): Blob {
    const [header, data] = dataUrl.split(',');
    const mime = header.match(/:(.*?);/)![1];
    const binary = atob(data);
    const array = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) array[i] = binary.charCodeAt(i);
    return new Blob([array], { type: mime });
  }

  private onSubmitComplete() {
    this.submitting = false;
    sessionStorage.removeItem('deposer_step');
    sessionStorage.removeItem('deposer_data');
    this.showFeedbackModal = true;
    this.feedbackStep = 1;
  }
  selectFeedback(rating: string) { this.feedbackRating = rating; }
  nextFeedback() { if (this.feedbackRating) this.feedbackStep = 2; }
  prevFeedback() { this.feedbackStep = 1; }
  closeFeedback() { this.showFeedbackModal = false; this.router.navigate(['/deposit-success']); }
  finishFeedback() {
    this.http.post<any>(`${this.apiUrl}/feedback`, { annonceId: this.submittedAnnonceId, rating: this.feedbackRating, category: this.annonce.category }).subscribe();
    this.showFeedbackModal = false;
    this.router.navigate(['/deposit-success']);
  }
}
