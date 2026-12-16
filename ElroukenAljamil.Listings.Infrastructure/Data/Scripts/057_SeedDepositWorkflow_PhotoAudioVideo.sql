-- ============================================================
-- 057: Seed Deposit Workflow — Matériel Electronique > Photo, audio et vidéo
-- Slug: photo-audio-video
-- Idempotent — checks existence before each INSERT
-- Steps: details -> description -> price -> location -> contact
-- IA activée (helperText='ai_enabled' sur annonce_description)
-- ============================================================

DECLARE @menuId            INT;
DECLARE @parentCatId       INT;
DECLARE @pavCatId          INT;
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

-- ── 3. Sous-catégorie Photo, audio et vidéo ──────────────────
IF NOT EXISTS (SELECT 1 FROM Categories WHERE Slug = 'photo-audio-video' AND MenuId = @menuId)
BEGIN
    INSERT INTO Categories (MenuId, ParentCategoryId, Name, Slug,
                             ShowInDeposit, IsLink, DisplayOrder, IsActive,
                             CreatedAt, Version)
    VALUES (@menuId, @parentCatId, N'Photo, audio et vidéo', 'photo-audio-video',
            1, 1, 4, 1, GETUTCDATE(), 0);
END
SELECT @pavCatId = Id FROM Categories WHERE Slug = 'photo-audio-video' AND MenuId = @menuId;

-- ── 4. Workflow ──────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM DepositWorkflows WHERE CategoryId = @pavCatId)
BEGIN
    INSERT INTO DepositWorkflows (CategoryId, Name, Description, IsActive, CreatedAt, Version)
    VALUES (@pavCatId, N'Dépôt Photo, audio et vidéo',
            N'Workflow de dépôt pour la catégorie Photo, audio et vidéo', 1, GETUTCDATE(), 0);
END
SELECT @workflowId = Id FROM DepositWorkflows WHERE CategoryId = @pavCatId;

-- ── 5. Étapes ────────────────────────────────────────────────
IF NOT EXISTS (SELECT 1 FROM WorkflowSteps WHERE WorkflowId = @workflowId)
BEGIN
    INSERT INTO WorkflowSteps (WorkflowId, StepOrder, Title, Subtitle, StepKey,
                                IsRequired, IsActive, CreatedAt)
    VALUES
    (@workflowId, 1, N'Dites-nous en plus sur votre article !',
     N'Renseignez les caractéristiques de votre appareil.', 'details', 1, 1, GETUTCDATE()),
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
    -- Univers (requis)
    (@stepDetailsId, 'pavUnivers', N'Univers', 'select', N'',
     N'[{"value":"photo_camera","label":"Appareil photo et caméra"},{"value":"audio","label":"Audio"},{"value":"video","label":"Vidéo"},{"value":"accessoires","label":"Accessoires"}]',
     '', '', '',
     1, 1, 1, NULL, '', '', GETUTCDATE()),

    -- Produit (optionnel, dépend de l'univers — géré côté frontend)
    -- On stocke toutes les options avec un champ "group" pour le filtrage frontend
    (@stepDetailsId, 'pavProduit', N'Produit', 'select', N'',
     N'[{"value":"appareil_photo","label":"Appareil photo","group":"photo_camera"},{"value":"objectifs_lentilles","label":"Objectifs et Lentilles","group":"photo_camera"},{"value":"accessoires_photo","label":"Accessoires photos","group":"photo_camera"},{"value":"camera","label":"Caméra","group":"photo_camera"},{"value":"drone","label":"Drone","group":"photo_camera"},{"value":"autres_photo","label":"Autres","group":"photo_camera"},{"value":"chaine_hifi","label":"Chaîne HIFI","group":"audio"},{"value":"enceintes","label":"Enceintes","group":"audio"},{"value":"ampli_hifi","label":"Ampli HIFI","group":"audio"},{"value":"casque","label":"Casque","group":"audio"},{"value":"ecouteurs","label":"Ecouteurs","group":"audio"},{"value":"platine_vinyle","label":"Platine vinyle et tourne disque","group":"audio"},{"value":"radio_reveil","label":"Radio réveil","group":"audio"},{"value":"lecteur_cd_dvd","label":"Lecteur CD / DVD","group":"audio"},{"value":"autres_audio","label":"Autres","group":"audio"},{"value":"television","label":"Télévision","group":"video"},{"value":"videoprojecteur","label":"Vidéoprojecteur","group":"video"},{"value":"decodeur_tv","label":"Décodeur et boitier TV connecté","group":"video"},{"value":"autres_video","label":"Autres","group":"video"},{"value":"accessoire","label":"Accessoire","group":"accessoires"},{"value":"cable_adaptateur","label":"Câble et adaptateur","group":"accessoires"},{"value":"autres_acc","label":"Autres","group":"accessoires"}]',
     '', '', '',
     0, 2, 1, NULL, '', '', GETUTCDATE()),

    -- Marque (optionnel)
    (@stepDetailsId, 'pavMarque', N'Marque', 'select', N'',
     N'[{"value":"apple","label":"Apple"},{"value":"audio_technica","label":"Audio-Technica"},{"value":"bang_olufsen","label":"Bang & Olufsen"},{"value":"beats","label":"Beats"},{"value":"benq","label":"Benq"},{"value":"bose","label":"Bose"},{"value":"canon","label":"Canon"},{"value":"denon","label":"Denon"},{"value":"devialet","label":"Devialet"},{"value":"dji","label":"DJI"},{"value":"epson","label":"Epson"},{"value":"fujifilm","label":"Fujifilm"},{"value":"gopro","label":"GoPro"},{"value":"harman_kardon","label":"Harman Kardon"},{"value":"hisense","label":"Hisense"},{"value":"jabra","label":"Jabra"},{"value":"jbl","label":"JBL"},{"value":"jvc","label":"JVC"},{"value":"kodak","label":"Kodak"},{"value":"leica","label":"Leica"},{"value":"lg","label":"LG"},{"value":"marantz","label":"Marantz"},{"value":"marshall","label":"Marshall"},{"value":"nikon","label":"Nikon"},{"value":"olympus","label":"Olympus"},{"value":"panasonic","label":"Panasonic"},{"value":"parrot","label":"Parrot"},{"value":"pentax","label":"Pentax"},{"value":"philips","label":"Philips"},{"value":"pioneer","label":"Pioneer"},{"value":"polaroid","label":"Polaroid"},{"value":"samsung","label":"Samsung"},{"value":"sennheiser","label":"Sennheiser"},{"value":"sharp","label":"Sharp"},{"value":"sonos","label":"Sonos"},{"value":"sony","label":"Sony"},{"value":"tcl","label":"TCL"},{"value":"technics","label":"Technics"},{"value":"toshiba","label":"Toshiba"},{"value":"ultimate_ears","label":"Ultimate Ears (UE)"},{"value":"yamaha","label":"Yamaha"},{"value":"autre","label":"Autre"}]',
     '', '', '',
     0, 3, 1, NULL, '', '', GETUTCDATE()),

    -- Année de fabrication (optionnel)
    (@stepDetailsId, 'pavAnnee', N'Année de fabrication', 'text', N'AAAA',
     '', '', '', '',
     0, 4, 1, 4, '', '', GETUTCDATE()),

    -- Numéro de série lisible (toggle)
    (@stepDetailsId, 'pavSerialVisible', N'Numéro de série lisible', 'toggle', '',
     '', 'false', '', '',
     0, 5, 1, NULL, '', '', GETUTCDATE()),

    -- Sous garantie constructeur (toggle)
    (@stepDetailsId, 'pavGarantie', N'Sous garantie constructeur', 'toggle', '',
     '', 'false', '', '',
     0, 6, 1, NULL, '', '', GETUTCDATE()),

    -- Couleur (optionnel)
    (@stepDetailsId, 'pavCouleur', N'Couleur', 'select', N'',
     N'[{"value":"argent","label":"Argent / Silver"},{"value":"blanc","label":"Blanc"},{"value":"bleu","label":"Bleu"},{"value":"gris","label":"Gris"},{"value":"jaune","label":"Jaune"},{"value":"marron","label":"Marron"},{"value":"noir","label":"Noir"},{"value":"or","label":"Or"},{"value":"or_rose","label":"Or rose"},{"value":"orange","label":"Orange"},{"value":"rose","label":"Rose"},{"value":"rouge","label":"Rouge"},{"value":"vert","label":"Vert"},{"value":"violet","label":"Violet"},{"value":"autre","label":"Autre"},{"value":"multicolore","label":"Multicolore"}]',
     '', '', '',
     0, 7, 1, NULL, '', '', GETUTCDATE()),

    -- État (requis)
    (@stepDetailsId, 'pavEtat', N'État', 'select', N'',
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
     N'Ex : Sony Alpha 7 IV - Boîtier nu - Très bon état', '', '', '', '',
     1, 1, 1, 200, '', '', GETUTCDATE()),
    (@stepDescId, 'annonce_description', N'Description de l''annonce', 'textarea_counter',
     N'Décrivez votre appareil : état, accessoires inclus, utilisation, défauts éventuels...', '', '', '', 'ai_enabled',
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

PRINT N'Seed PhotoAudioVideo termine. CategoryId=' + CAST(@pavCatId AS NVARCHAR(10))
    + N', WorkflowId=' + CAST(@workflowId AS NVARCHAR(10));
