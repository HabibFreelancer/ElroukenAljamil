-- ============================================================
-- 054: Seed Deposit Workflow for "Matériel Electronique > Ordinateurs"
-- Slug: ordinateurs
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> location -> contact
-- IA activée (helperText='ai_enabled' sur annonce_description)
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @pcCatId           INT;
DECLARE @workflowId        INT;
DECLARE @stepDetailsId     INT;
DECLARE @stepDescId        INT;
DECLARE @stepPriceId       INT;
DECLARE @stepLocationId    INT;
DECLARE @stepContactId     INT;

-- ── 1. Menu Matériel Electronique ────────────────────────────
SELECT @menuId = Id FROM Menus WHERE Slug = 'electronique';
IF @menuId IS NULL SELECT @menuId = Id FROM Menus WHERE Name LIKE N'%lectronique%';

IF @menuId IS NULL
BEGIN
    PRINT 'Menu Electronique not found. Aborting.';
    RETURN;
END

-- ── 2. Catégorie parente ─────────────────────────────────────
SELECT @parentCatId = Id FROM Categories
WHERE MenuId = @menuId AND ParentCategoryId IS NULL;

-- ── 3. Sous-catégorie Ordinateurs ────────────────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'ordinateurs' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Ordinateurs', 'ordinateurs',
            1, 1, 1, 1, GETUTCDATE(), 0);
END
SELECT @pcCatId = Id FROM Categories WHERE Slug = 'ordinateurs' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @pcCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@pcCatId, N'Dépôt Ordinateurs',
            N'Workflow de dépôt pour la catégorie Ordinateurs', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @pcCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus sur votre article',
     N'Renseignez les caractéristiques de votre ordinateur.', 'details', 1, 1, GETUTCDATE()),
    (@workflowId, 2, N'Décrivez votre bien !',
     N'Une bonne description augmente vos chances de vendre rapidement.', 'description', 1, 1, GETUTCDATE()),
    (@workflowId, 3, N'Quel est votre prix ?',
     N'Indiquez le prix de vente.', 'price', 1, 1, GETUTCDATE()),
    (@workflowId, 4, N'Où se situe votre bien ?',
     N'Indiquez la localisation pour être trouvé facilement.', 'location', 1, 1, GETUTCDATE()),
    (@workflowId, 5, N'Vos coordonnées',
     N'Vérifiez vos informations de contact avant publication.', 'contact', 1, 1, GETUTCDATE());
END

SELECT @stepDetailsId  = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'details';
SELECT @stepDescId     = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'description';
SELECT @stepPriceId    = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'price';
SELECT @stepLocationId = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'location';
SELECT @stepContactId  = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'contact';

-- ── 6. Champs — Étape "Dites-nous en plus" ───────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDetailsId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    -- Type (requis)
    (@stepDetailsId, 'pcType', N'Type', 'select', N'',
     N'[{"value":"fixe","label":"Fixe"},{"value":"portable","label":"Portable"},{"value":"unite_centrale","label":"Unité centrale (seule)"}]',
     '', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Usage (optionnel)
    (@stepDetailsId, 'pcUsage', N'Usage', 'select', N'',
     N'[{"value":"gaming","label":"Gaming"},{"value":"polyvalent","label":"Polyvalent"},{"value":"bureautique","label":"Bureautique"}]',
     '', '', '',
     0, 2, 1, NULL, '', '', GETUTCDATE()),

    -- Marque (optionnel)
    (@stepDetailsId, 'pcMarque', N'Marque', 'select', N'',
     N'[{"value":"apple","label":"Apple"},{"value":"samsung","label":"Samsung"},{"value":"hp","label":"HP"},{"value":"dell","label":"Dell"},{"value":"lenovo","label":"Lenovo"},{"value":"microsoft","label":"Microsoft"},{"value":"asus","label":"Asus"},{"value":"acer","label":"Acer"},{"value":"msi","label":"MSI"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     0, 3, 1, NULL, '', '', GETUTCDATE()),

    -- Taille écran — options dynamiques selon pcType, géré côté frontend
    -- On stocke toutes les options, le frontend filtre selon pcType
    (@stepDetailsId, 'pcEcran', N'Taille d''écran', 'select', N'',
     N'[{"value":"fixe_24","label":"Jusqu''à 24 pouces (60cm)","group":"fixe"},{"value":"fixe_24_26","label":"24 à 26 pouces (60 à 66cm)","group":"fixe"},{"value":"fixe_26_28","label":"26 à 28 pouces (66 à 71cm)","group":"fixe"},{"value":"fixe_28_30","label":"28 à 30 pouces (71 à 76cm)","group":"fixe"},{"value":"fixe_31plus","label":"31 pouces (80cm) et plus","group":"fixe"},{"value":"port_12","label":"Jusqu''à 12 pouces (32cm)","group":"portable"},{"value":"port_12_14","label":"12 à 14 pouces (33cm à 37cm)","group":"portable"},{"value":"port_15_16","label":"15 à 16 pouces (38cm à 42cm)","group":"portable"},{"value":"port_17plus","label":"17 pouces (43cm) et plus","group":"portable"}]',
     '', '', '',
     0, 4, 1, NULL, '', '', GETUTCDATE()),

    -- Année de fabrication (optionnel)
    (@stepDetailsId, 'pcAnnee', N'Année de fabrication', 'text', N'AAAA',
     '', '', '', '',
     0, 5, 1, 4, '', '', GETUTCDATE()),

    -- Numéro de série lisible (toggle)
    (@stepDetailsId, 'pcSerialVisible', N'Numéro de série lisible', 'toggle', '',
     '', 'false', '', '',
     0, 6, 1, NULL, '', '', GETUTCDATE()),

    -- Sous garantie constructeur (toggle)
    (@stepDetailsId, 'pcGarantie', N'Sous garantie constructeur', 'toggle', '',
     '', 'false', '', '',
     0, 7, 1, NULL, '', '', GETUTCDATE()),

    -- État (requis)
    (@stepDetailsId, 'pcEtat', N'État', 'select', N'',
     N'[{"value":"neuf","label":"État neuf"},{"value":"tres_bon","label":"Très bon état"},{"value":"bon","label":"Bon état"},{"value":"satisfaisant","label":"État satisfaisant"},{"value":"pieces","label":"Pour pièces"}]',
     '', '', 'condition_guide',
     1, 8, 1, NULL, '', '', GETUTCDATE());
END

-- ── 7. Champs — Étape "Décrivez votre bien !" (IA activée) ───
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDescId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepDescId, 'description', N'Titre de l''annonce', 'text_counter',
     N'Ex : Dell XPS 15 - i7 - 16Go RAM - SSD 512Go', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre ordinateur : processeur, RAM, stockage, état, accessoires inclus...', '', '', '', 'ai_enabled',
     1, 2, 1, 4000, '', '', GETUTCDATE());
END

-- ── 8. Champs — Étape "Prix" ─────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepPriceId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepPriceId, 'price', N'Votre prix de vente', 'price_gauge',
     N'Ex: 1500', '', '', 'TND', '',
     1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 9. Champs — Étape "Localisation" ─────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepLocationId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepLocationId, 'address', N'Adresse', 'address',
     N'Tapez votre adresse...', '', '', '', N'Complétez votre adresse pour être trouvé facilement.',
     1, 1, 1, NULL, '', '', GETUTCDATE());
END

-- ── 10. Champs — Étape "Contact" ─────────────────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepContactId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepContactId, 'email', N'Email', 'email', N'', '', '', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),
    (@stepContactId, 'phone', N'Téléphone', 'phone', N'', '', '', '', '',
     1, 2, 1, NULL, '', '', GETUTCDATE()),
    (@stepContactId, 'hidePhone', N'Masquer le numéro', 'toggle', '', '', 'false', '', '',
     0, 3, 1, NULL, '', '', GETUTCDATE());
END

PRINT N'Seed Ordinateurs termine. CategoryId=' + CAST(@pcCatId AS NVARCHAR(10))
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR(10));
