-- ============================================================
-- 042: Seed Deposit Workflow for "Véhicules > Vélos"
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> photos -> location -> contact
-- ============================================================

DECLARE @menuId       INT;
DECLARE @parentCatId  INT;
DECLARE @velosCatId   INT;
DECLARE @workflowId   INT;
DECLARE @stepDetailsId   INT;
DECLARE @stepDescId      INT;
DECLARE @stepPriceId     INT;
DECLARE @stepPhotosId    INT;
DECLARE @stepLocationId  INT;
DECLARE @stepContactId   INT;

-- ── 1. Menu (Véhicules) ──────────────────────────────────────
SELECT @menuId = Id FROM Menus WHERE Name LIKE N'%hicule%';

IF @menuId IS NULL
BEGIN
    PRINT 'Menu Véhicules not found. Aborting.';
    RETURN;
END

-- ── 2. Catégorie parente Véhicules ───────────────────────────
SELECT @parentCatId = Id FROM Categories
WHERE MenuId = @menuId AND ParentCategoryId IS NULL AND Name LIKE N'%hicule%';

-- ── 3. Sous-catégorie Vélos ──────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'velos' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Vélos', 'velos',
            1, 1, 20, 1, GETUTCDATE(), 0);
END
SELECT @velosCatId = Id FROM Categories WHERE Slug = 'velos' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @velosCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@velosCatId, N'Dépôt Vélos',
            N'Workflow de dépôt pour la catégorie Vélos', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @velosCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus',
     N'Renseignez les caractéristiques de votre vélo.', 'details', 1, 1, GETUTCDATE()),
    (@workflowId, 2, N'Décrivez votre bien !',
     N'Une bonne description augmente vos chances de vendre rapidement.', 'description', 1, 1, GETUTCDATE()),
    (@workflowId, 3, N'Quel est votre prix ?',
     N'Indiquez le prix de vente.', 'price', 1, 1, GETUTCDATE()),
    (@workflowId, 4, N'Ajoutez des photos',
     N'Ajoutez jusqu''à 5 photos de votre vélo.', 'photos', 0, 1, GETUTCDATE()),
    (@workflowId, 5, N'Où se situe votre bien ?',
     N'Indiquez la localisation pour être trouvé facilement.', 'location', 1, 1, GETUTCDATE()),
    (@workflowId, 6, N'Vos coordonnées',
     N'Vérifiez vos informations de contact avant publication.', 'contact', 1, 1, GETUTCDATE());
END

SELECT @stepDetailsId  = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'details';
SELECT @stepDescId     = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'description';
SELECT @stepPriceId    = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'price';
SELECT @stepPhotosId   = Id FROM WorkflowSteps WHERE WorkflowId = @workflowId AND StepKey = 'photos';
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
    -- Univers
    (@stepDetailsId, 'bikeUnivers', N'Univers', 'select', N'Choisissez',
     N'[{"value":"femme","label":"Femme"},{"value":"homme","label":"Homme"},{"value":"enfant","label":"Enfant"},{"value":"mixte","label":"Mixte"}]',
     '', '', '', 1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Type
    (@stepDetailsId, 'bikeType', N'Type', 'select', N'Choisissez',
     N'[{"value":"enfant","label":"Enfant"},{"value":"vtt","label":"VTT"},{"value":"loisirs_vtc","label":"Vélo de loisirs / VTC"},{"value":"route","label":"Vélo de route"},{"value":"bmx","label":"BMX"},{"value":"electrique","label":"Vélo électrique"},{"value":"pliant","label":"Vélo pliant"},{"value":"ville","label":"Vélo de ville"},{"value":"cargo","label":"Vélo cargo"},{"value":"pignon_fixe","label":"Pignon fixe"},{"value":"tandem","label":"Tandem"},{"value":"hollandais","label":"Vélo hollandais"},{"value":"fatbike","label":"Fatbike"},{"value":"adolescent","label":"Adolescent"},{"value":"triathlon","label":"Vélo de triathlon"},{"value":"autre","label":"Autre"}]',
     '', '', '', 1, 2, 1, NULL, '', '', GETUTCDATE()),

    -- Taille
    (@stepDetailsId, 'bikeSize', N'Taille', 'select', N'Choisissez',
     N'[{"value":"xs","label":"XS"},{"value":"s","label":"S"},{"value":"m","label":"M"},{"value":"l","label":"L"},{"value":"xl","label":"XL"}]',
     '', '', '', 0, 3, 1, NULL, '', '', GETUTCDATE()),

    -- Taille de roue
    (@stepDetailsId, 'bikeWheelSize', N'Taille de roue', 'select', N'Choisissez',
     N'[{"value":"10","label":"10\" (ETRTO 152)"},{"value":"12","label":"12\" (ETRTO 203)"},{"value":"16","label":"16\" (ETRTO 305)"},{"value":"18","label":"18\" (ETRTO 355)"},{"value":"20","label":"20\" (ETRTO 406)"},{"value":"22","label":"22\" (ETRTO 457)"},{"value":"24","label":"24\" (ETRTO 507)"},{"value":"26","label":"26\" (ETRTO 559)"},{"value":"27_5","label":"27,5\" (ETRTO 584)"},{"value":"28","label":"28\" (ETRTO 622)"},{"value":"29","label":"29\" (ETRTO 622)"},{"value":"autre","label":"Autre"}]',
     '', '', '', 0, 4, 1, NULL, '', '', GETUTCDATE()),

    -- Marque
    (@stepDetailsId, 'bikeBrand', N'Marque', 'select', N'Choisissez',
     N'[{"value":"bh","label":"BH"},{"value":"bianchi","label":"Bianchi"},{"value":"bmc","label":"BMC"},{"value":"brompton","label":"Brompton"},{"value":"cannondale","label":"Cannondale"},{"value":"canyon","label":"Canyon"},{"value":"cervelo","label":"Cervélo"},{"value":"cube","label":"Cube"},{"value":"decathlon_btwin","label":"Decathlon / Btwin"},{"value":"elops","label":"Elops"},{"value":"focus","label":"Focus"},{"value":"gazelle","label":"Gazelle"},{"value":"giant","label":"Giant"},{"value":"gitane","label":"Gitane"},{"value":"haibike","label":"Haibike"},{"value":"kalkhoff","label":"Kalkhoff"},{"value":"lapierre","label":"Lapierre"},{"value":"look","label":"Look"},{"value":"mc_sunn","label":"MC (Monocycle) ou Sunn"},{"value":"merida","label":"Merida"},{"value":"moustache","label":"Moustache"},{"value":"nakamura","label":"Nakamura"},{"value":"orbea","label":"Orbea"},{"value":"peugeot_cycles","label":"Peugeot Cycles"},{"value":"raleigh","label":"Raleigh"},{"value":"riverside","label":"Riverside"},{"value":"rockrider","label":"Rockrider"},{"value":"scott","label":"Scott"},{"value":"specialized","label":"Specialized"},{"value":"trek","label":"Trek"},{"value":"triban","label":"Triban"},{"value":"van_rysel","label":"Van Rysel"},{"value":"sans_marque","label":"Sans marque"},{"value":"autre","label":"Autre"}]',
     '', '', '', 0, 5, 1, NULL, '', '', GETUTCDATE()),

    -- Couleur
    (@stepDetailsId, 'bikeColor', N'Couleur', 'select', N'Choisissez',
     N'[{"value":"beige","label":"Beige"},{"value":"blanc","label":"Blanc"},{"value":"bleu","label":"Bleu"},{"value":"gris","label":"Gris"},{"value":"jaune","label":"Jaune"},{"value":"marron","label":"Marron"},{"value":"multicolore","label":"Multicolore"},{"value":"noir","label":"Noir"},{"value":"orange","label":"Orange"},{"value":"rose","label":"Rose"},{"value":"rouge","label":"Rouge"},{"value":"vert","label":"Vert"},{"value":"violet","label":"Violet"},{"value":"autre","label":"Autre"}]',
     '', '', '', 0, 6, 1, NULL, '', '', GETUTCDATE()),

    -- État (helperText = 'condition_guide' pour afficher le lien Guide des états)
    (@stepDetailsId, 'bikeCondition', N'État', 'select', N'Choisissez',
     N'[{"value":"neuf","label":"État neuf"},{"value":"tres_bon","label":"Très bon état"},{"value":"bon","label":"Bon état"},{"value":"satisfaisant","label":"État satisfaisant"},{"value":"pieces","label":"Pour pièces"}]',
     '', '', 'condition_guide', 1, 7, 1, NULL, '', '', GETUTCDATE());
END

-- ── 7. Champs — Étape "Décrivez votre bien !" ────────────────
IF NOT EXISTS (SELECT 1 FROM StepFields WHERE StepId = @stepDescId)
BEGIN
    INSERT INTO StepFields (StepId, FieldKey, Label, FieldType, Placeholder,
                             Options, DefaultValue, Suffix, HelperText,
                             IsRequired, DisplayOrder, IsActive,
                             MaxLength, ValidationRegex, VisibilityCondition, CreatedAt)
    VALUES
    (@stepDescId, 'description', N'Titre de l''annonce', 'text_counter',
     N'Ex: VTT Giant Talon 2022 taille M', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre vélo : état, équipements, historique...', '', '', '', 'ai_enabled',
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
     N'Ex: 350', '', '', 'TND', '',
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

PRINT N'Seed Vélos terminé. CategoryId=' + CAST(@velosCatId AS NVARCHAR)
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR);
