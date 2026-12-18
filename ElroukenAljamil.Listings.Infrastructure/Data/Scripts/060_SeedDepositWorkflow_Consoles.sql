-- ============================================================
-- 060: Seed Deposit Workflow — Matériel Electronique > Consoles
-- Slug: consoles
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> location -> contact
-- IA activée (helperText='ai_enabled' sur annonce_description)
-- Préfixe champs : con
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @conCatId          INT;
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

-- ── 3. Sous-catégorie Consoles ────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'consoles' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Consoles', 'consoles',
            1, 1, 7, 1, GETUTCDATE(), 0);
END
SELECT @conCatId = Id FROM Categories WHERE Slug = 'consoles' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @conCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@conCatId, N'Dépôt Consoles',
            N'Workflow de dépôt pour la catégorie Consoles', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @conCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus sur votre article !',
     N'Renseignez les caractéristiques de votre console ou accessoire.', 'details', 1, 1, GETUTCDATE()),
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
    -- Type Console/Accessoire (radio, requis)
    (@stepDetailsId, 'conType', N'Type', 'radio', N'',
     N'[{"value":"console","label":"Console"},{"value":"accessoire","label":"Accessoire"}]',
     'console', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Marque (requis)
    (@stepDetailsId, 'conMarque', N'Marque', 'select', N'',
     N'[{"value":"sony","label":"Sony"},{"value":"nintendo","label":"Nintendo"},{"value":"microsoft","label":"Microsoft"},{"value":"sega","label":"Sega"},{"value":"neo_geo","label":"Neo-Geo AES"},{"value":"amiga","label":"Amiga"},{"value":"atari","label":"Atari"},{"value":"amstrad","label":"Amstrad"},{"value":"retro_autre","label":"Autre constructeur retrogaming"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     1, 2, 1, NULL, '', '', GETUTCDATE()),

    -- Modèle (dépend de la marque, géré côté frontend)
    (@stepDetailsId, 'conModele', N'Modèle', 'select', N'',
     N'[{"value":"autre","label":"Autre"}]',
     '', '', '',
     0, 3, 1, NULL, '', '', GETUTCDATE()),

    -- Type d'accessoire (visible seulement si conType=accessoire)
    (@stepDetailsId, 'conTypeAccessoire', N'Type d''accessoire', 'select', N'',
     N'[{"value":"casque_vr","label":"Casque VR et caméra"},{"value":"casque_gaming","label":"Casque gaming"},{"value":"manette","label":"Manette et contrôleur"},{"value":"volant_pedalier","label":"Volant et pédalier"},{"value":"support_station","label":"Support et station"},{"value":"cable_batterie","label":"Câble, batterie et chargeur"},{"value":"housse_protection","label":"Housse et protection"},{"value":"accessoires_specifiques","label":"Accessoires spécifiques (guitare, pistolet, balance ...)"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     0, 4, 1, NULL, '', '{"field":"conType","values":["accessoire"]}', GETUTCDATE()),

    -- Couleur (optionnel)
    (@stepDetailsId, 'conCouleur', N'Couleur', 'select', N'',
     N'[{"value":"argent","label":"Argent / Silver"},{"value":"blanc","label":"Blanc"},{"value":"bleu","label":"Bleu"},{"value":"gris","label":"Gris"},{"value":"jaune","label":"Jaune"},{"value":"marron","label":"Marron"},{"value":"noir","label":"Noir"},{"value":"or","label":"Or"},{"value":"or_rose","label":"Or rose"},{"value":"orange","label":"Orange"},{"value":"rose","label":"Rose"},{"value":"rouge","label":"Rouge"},{"value":"vert","label":"Vert"},{"value":"violet","label":"Violet"},{"value":"autre","label":"Autre"},{"value":"multicolore","label":"Multicolore"}]',
     '', '', '',
     0, 5, 1, NULL, '', '', GETUTCDATE()),

    -- Année de fabrication (optionnel)
    (@stepDetailsId, 'conAnnee', N'Année de fabrication', 'text', N'AAAA',
     '', '', '', '',
     0, 6, 1, 4, '', '', GETUTCDATE()),

    -- Numéro de série lisible (toggle)
    (@stepDetailsId, 'conSerialVisible', N'Numéro de série lisible', 'toggle', '',
     '', 'false', '', '',
     0, 7, 1, NULL, '', '', GETUTCDATE()),

    -- Sous garantie constructeur (toggle)
    (@stepDetailsId, 'conGarantie', N'Sous garantie constructeur', 'toggle', '',
     '', 'false', '', '',
     0, 8, 1, NULL, '', '', GETUTCDATE()),

    -- État (requis)
    (@stepDetailsId, 'conEtat', N'État', 'select', N'',
     N'[{"value":"neuf","label":"État neuf"},{"value":"tres_bon","label":"Très bon état"},{"value":"bon","label":"Bon état"},{"value":"satisfaisant","label":"État satisfaisant"},{"value":"pieces","label":"Pour pièces"}]',
     '', '', 'condition_guide',
     1, 9, 1, NULL, '', '', GETUTCDATE());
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
     N'Ex : PS5 Sony - Blanc - Très bon état', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre console ou accessoire : état, accessoires inclus, historique...', '', '', '', 'ai_enabled',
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
     N'Ex: 250', '', '', 'TND', '',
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

PRINT N'Seed Consoles terminé. CategoryId=' + CAST(@conCatId AS NVARCHAR(10))
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR(10));
