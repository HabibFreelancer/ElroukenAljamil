-- ============================================================
-- 055: Seed Deposit Workflow — Matériel Electronique > Accessoire informatique
-- Slug: accessoire-informatique
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> location -> contact
-- IA activée (helperText='ai_enabled' sur annonce_description)
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @accCatId          INT;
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

-- ── 3. Sous-catégorie Accessoire informatique ─────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'accessoire-informatique' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Accessoire informatique', 'accessoire-informatique',
            1, 1, 2, 1, GETUTCDATE(), 0);
END
SELECT @accCatId = Id FROM Categories WHERE Slug = 'accessoire-informatique' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @accCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@accCatId, N'Dépôt Accessoire informatique',
            N'Workflow de dépôt pour la catégorie Accessoire informatique', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @accCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus sur votre article !',
     N'Renseignez les caractéristiques de votre accessoire informatique.', 'details', 1, 1, GETUTCDATE()),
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
    -- Produit (requis) — grouped select géré côté frontend
    (@stepDetailsId, 'accProduit', N'Produit', 'select', N'',
     N'[{"value":"carte_graphique","label":"Carte graphique"},{"value":"carte_mere","label":"Carte mère"},{"value":"processeur","label":"Processeur"},{"value":"refroidisseur","label":"Refroidisseur et ventilateur"},{"value":"logiciel","label":"Logiciel"},{"value":"ecran_moniteur","label":"Écran / moniteur"},{"value":"clavier_souris","label":"Clavier et souris"},{"value":"tapis_souris","label":"Tapis de souris"},{"value":"imprimante_scanner","label":"Imprimante et scanner"},{"value":"reseau_modem","label":"Réseau et modem"},{"value":"webcam","label":"Webcam / caméra"},{"value":"cable_adaptateur","label":"Câble et adaptateur"},{"value":"disque_dur","label":"Disque dur (SSD, HDD)"},{"value":"lecteur","label":"Lecteur"},{"value":"stockage_leger","label":"Stockage léger (cartes SD, disques, clés USB)"},{"value":"hub_station","label":"Hub / station d''accueil"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Marque (optionnel)
    (@stepDetailsId, 'accMarque', N'Marque', 'select', N'',
     N'[{"value":"adobe","label":"Adobe"},{"value":"amd","label":"AMD"},{"value":"anker","label":"Anker"},{"value":"apple","label":"Apple"},{"value":"asus","label":"Asus"},{"value":"belkin","label":"Belkin"},{"value":"canon","label":"Canon"},{"value":"corsair","label":"Corsair"},{"value":"dell","label":"Dell"},{"value":"hp","label":"HP"},{"value":"intel","label":"Intel"},{"value":"kingston","label":"Kingston"},{"value":"lg","label":"LG"},{"value":"logitech","label":"Logitech"},{"value":"microsoft","label":"Microsoft"},{"value":"msi","label":"MSI"},{"value":"nvidia","label":"NVIDIA"},{"value":"qnap","label":"QNAP"},{"value":"razer","label":"Razer"},{"value":"samsung","label":"Samsung"},{"value":"sandisk","label":"SanDisk"},{"value":"steelseries","label":"SteelSeries"},{"value":"synology","label":"Synology"},{"value":"ugreen","label":"Ugreen"},{"value":"western_digital","label":"Western Digital"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     0, 2, 1, NULL, '', '', GETUTCDATE()),

    -- État (requis)
    (@stepDetailsId, 'accEtat', N'État', 'select', N'',
     N'[{"value":"neuf","label":"État neuf"},{"value":"tres_bon","label":"Très bon état"},{"value":"bon","label":"Bon état"},{"value":"satisfaisant","label":"État satisfaisant"},{"value":"pieces","label":"Pour pièces"}]',
     '', '', 'condition_guide',
     1, 3, 1, NULL, '', '', GETUTCDATE());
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
     N'Ex : Logitech MX Master 3 - Souris sans fil', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre accessoire : état, compatibilité, accessoires inclus...', '', '', '', 'ai_enabled',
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
     N'Ex: 150', '', '', 'TND', '',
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

PRINT N'Seed AccessoireInformatique termine. CategoryId=' + CAST(@accCatId AS NVARCHAR(10))
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR(10));
