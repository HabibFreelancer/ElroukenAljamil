-- ============================================================
-- 058: Seed Deposit Workflow for "Matériel Electronique > Téléphone et objet connecté"
-- Slug: telephone-objet-connecte
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> location -> contact
-- IA activée (helperText='ai_enabled' sur annonce_description)
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @telCatId          INT;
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

-- ── 3. Sous-catégorie Téléphone et objet connecté ────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'telephones' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Téléphones & Objets connectés', 'telephones',
            1, 1, 5, 1, GETUTCDATE(), 0);
END
SELECT @telCatId = Id FROM Categories WHERE Slug = 'telephones' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @telCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@telCatId, N'Dépôt Téléphone et objet connecté',
            N'Workflow de dépôt pour la catégorie Téléphone et objet connecté', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @telCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus sur votre article !',
     N'Renseignez les caractéristiques de votre téléphone ou objet connecté.', 'details', 1, 1, GETUTCDATE()),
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
    -- Produit (requis)
    (@stepDetailsId, 'telProduit', N'Produit', 'select', N'',
     N'[{"value":"smartphone","label":"Smartphone"},{"value":"telephone_fixe","label":"Téléphone fixe"},{"value":"montre_connectee","label":"Montre connectée"},{"value":"gps_balise","label":"GPS et balise (AirTag, SmarTag)"},{"value":"bracelet_connecte","label":"Bracelet connecté"},{"value":"assistant_vocal","label":"Assistant vocal"},{"value":"domotique","label":"Domotique"},{"value":"autres","label":"Autres"}]',
     '', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Marque (optionnel)
    (@stepDetailsId, 'telMarque', N'Marque', 'select', N'',
     N'[{"value":"apple","label":"Apple"},{"value":"huawei","label":"Huawei"},{"value":"samsung","label":"Samsung"},{"value":"xiaomi","label":"Xiaomi"},{"value":"alcatel","label":"Alcatel"},{"value":"archos","label":"Archos"},{"value":"asus","label":"Asus"},{"value":"blackberry","label":"Blackberry"},{"value":"fairphone","label":"Fairphone"},{"value":"google","label":"Google"},{"value":"honor","label":"Honor"},{"value":"htc","label":"HTC"},{"value":"lenovo","label":"Lenovo"},{"value":"lg","label":"LG"},{"value":"microsoft","label":"Microsoft"},{"value":"mobiwire","label":"Mobiwire"},{"value":"motorola","label":"Motorola"},{"value":"nokia","label":"Nokia"},{"value":"oneplus","label":"One plus"},{"value":"oppo","label":"Oppo"},{"value":"sony","label":"Sony"},{"value":"wiko","label":"Wiko"},{"value":"zte","label":"ZTE"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     0, 2, 1, NULL, '', '', GETUTCDATE()),

    -- Couleur (optionnel)
    (@stepDetailsId, 'telCouleur', N'Couleur', 'select', N'',
     N'[{"value":"argent","label":"Argent / Silver"},{"value":"blanc","label":"Blanc"},{"value":"bleu","label":"Bleu"},{"value":"gris","label":"Gris"},{"value":"jaune","label":"Jaune"},{"value":"marron","label":"Marron"},{"value":"noir","label":"Noir"},{"value":"or","label":"Or"},{"value":"or_rose","label":"Or rose"},{"value":"orange","label":"Orange"},{"value":"rose","label":"Rose"},{"value":"rouge","label":"Rouge"},{"value":"vert","label":"Vert"},{"value":"violet","label":"Violet"},{"value":"autre","label":"Autre"},{"value":"multicolore","label":"Multicolore"}]',
     '', '', '',
     0, 3, 1, NULL, '', '', GETUTCDATE()),

    -- Capacité de stockage (optionnel)
    (@stepDetailsId, 'telStockage', N'Capacité de stockage', 'select', N'',
     N'[{"value":"8go","label":"8 Go"},{"value":"16go","label":"16 Go"},{"value":"32go","label":"32 Go"},{"value":"64go","label":"64 Go"},{"value":"128go","label":"128 Go"},{"value":"256go","label":"256 Go"},{"value":"512go","label":"512 Go"},{"value":"plus_512go","label":"+ de 512 Go"}]',
     '', '', '',
     0, 4, 1, NULL, '', '', GETUTCDATE()),

    -- Année de fabrication (optionnel)
    (@stepDetailsId, 'telAnnee', N'Année de fabrication', 'text', N'AAAA',
     '', '', '', '',
     0, 5, 1, 4, '', '', GETUTCDATE()),

    -- Numéro de série lisible (toggle)
    (@stepDetailsId, 'telSerialVisible', N'Numéro de série lisible', 'toggle', '',
     '', 'false', '', '',
     0, 6, 1, NULL, '', '', GETUTCDATE()),

    -- Sous garantie constructeur (toggle)
    (@stepDetailsId, 'telGarantie', N'Sous garantie constructeur', 'toggle', '',
     '', 'false', '', '',
     0, 7, 1, NULL, '', '', GETUTCDATE()),

    -- État (requis)
    (@stepDetailsId, 'telEtat', N'État', 'select', N'',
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
     N'Ex : iPhone 14 Pro - 256 Go - Noir - Très bon état', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre article : modèle, stockage, état, accessoires inclus...', '', '', '', 'ai_enabled',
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
     N'Ex: 500', '', '', 'TND', '',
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

PRINT N'Seed Téléphone et objet connecté terminé. CategoryId=' + CAST(@telCatId AS NVARCHAR(10))
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR(10));
