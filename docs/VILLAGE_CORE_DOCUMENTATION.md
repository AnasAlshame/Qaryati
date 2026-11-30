# توثيق منصة قرية (Qaryati Platform) - منصة المعرفة للقرى الفلسطينية

> للاطلاع على المعمارية الكاملة ومخطط قاعدة البيانات لجميع الوحدات بعد الدمج: [ARCHITECTURE.md](ARCHITECTURE.md). Full integrated architecture and ERD: [ARCHITECTURE.md](ARCHITECTURE.md).
## التوثيق الهندسي المعتمد للشخص الأول: إعداد المشروع وموديل القرى الأساسي (Project Setup & Village Core)

---

## 1. نظرة عامة على النظام والمعمارية (System Architecture)
تم تصميم وتطوير النواة البرمجية للمشروع باتباع المعمارية الطبقية الصارمة (Strict Layered Clean Architecture) لضمان فصل المسؤوليات وتسهيل اختبار وصيانة الكود البرمجي:

```mermaid
flowchart TD
    Client["Client / Frontend / API-Dog / Postman"]
    
    subgraph SharedInfra["Shared Infrastructure & Middleware"]
        ReqLogger["Request Logger & Correlation ID (x-request-id)"]
        Sanitizer["Sensitive Data Redaction (sanitizeUrl, sanitizeString)"]
        ErrorHandler["Centralized Error Handler"]
    end

    subgraph VillageCore["Village Core Module"]
        Routes["Routes (/api/v1/villages)"]
        Validators["Zod Validation Middleware"]
        Controllers["Controllers (HTTP Status & Response Formatting)"]
        Services["Services (Business Logic & Transactions)"]
        Repositories["Repositories (Data Access & Raw SQL Sorting)"]
        Models["Sequelize Models (Village, VillageName, Governorate)"]
    end

    DB[(PostgreSQL 16 Database)]

    Client -->|HTTP Request| ReqLogger
    ReqLogger --> Routes
    Routes --> Validators
    Validators --> Controllers
    Controllers --> Services
    Services --> Repositories
    Repositories --> Models
    Models --> DB

    ErrorHandler -.->|Masks internal errors & formats error JSON| Client
    ReqLogger -.-> Sanitizer
```

### بنية المجلدات المعتمدة (Folder Structure):
* `src/config/`: تهيئة البيئة والاتصال بقاعدة البيانات (`database.ts`, `env.ts`).
* `src/models/`: نماذج البيانات وربط العلاقات (`village.model.ts`, `village-name.model.ts`, `governorate.model.ts`, `index.ts`).
* `src/repositories/`: طبقة الوصول المباشر للبيانات (`village.repository.ts`, `village-name.repository.ts`).
* `src/services/`: منطق الأعمال، التحقق من التكرار، وإدارة المعاملات الموزعة (`village.service.ts`, `village-name.service.ts`).
* `src/controllers/`: استقبال طلبات HTTP والتحكم في كود الحالة والردود (`village.controller.ts`, `village-name.controller.ts`, `health.controller.ts`).
* `src/routes/`: تعريف المسارات وتوجيه الطلبات عبر الـ Middlewares (`village.routes.ts`, `health.routes.ts`, `index.ts`).
* `src/validators/`: التحقق الدقيق من صحة المدخلات باستخدام Zod (`village.validator.ts`, `common.validator.ts`).
* `src/middleware/`: المعالجة المركزية للأخطاء والمسارات غير المعرفة والتحقق (`error-handler.ts`, `not-found.ts`, `validate-request.ts`).
* `src/utils/`: أدوات مساعدة ونظام التسجيل المركزي وحماية البيانات الحساسة (`logger.ts`, `api-response.ts`, `async-handler.ts`).
* `migrations/`: ملفات بناء وتعديل جداول قاعدة البيانات بأسلوب تسلسلي غير قابل للكسر.
* `seeders/`: بذور البيانات الأولية (المحافظات الفلسطينية الـ 16 والقرى النموذجية المتوافقة إدارياً مع تصنيف PCBS).
* `tests/`: اختبارات الوحدة (Unit Tests)، اختبارات HTTP، واختبارات التكامل مع قاعدة بيانات حقيقية (Integration Tests).

---

## 2. مخطط علاقات الكيانات في قاعدة البيانات (Entity-Relationship Diagram - ERD)

```mermaid
erDiagram
    GOVERNORATES ||--o{ VILLAGES : "contains (1:N)"
    VILLAGES ||--o{ VILLAGE_NAMES : "has_names (1:N)"

    GOVERNORATES {
        uuid id PK "Primary Key (Fixed UUID v4)"
        string name_ar "Mandatory Arabic Governorate Name"
        string name_en "Mandatory English Governorate Name"
        timestamp created_at "Created Timestamp"
        timestamp updated_at "Updated Timestamp"
    }

    VILLAGES {
        uuid id PK "Primary Key (UUID v4)"
        text name_origin "Documented Naming Origin / Etymology (Optional)"
        uuid governorate_id FK "References governorates(id)"
        timestamp created_at "Created Timestamp"
        timestamp updated_at "Updated Timestamp"
    }

    VILLAGE_NAMES {
        uuid id PK "Primary Key (UUID v4)"
        uuid village_id FK "References villages(id) ON DELETE CASCADE"
        string name "Village Name in given language & category"
        string language "Language code (ar, en, etc.)"
        string type "Enum: CURRENT, ALTERNATIVE, HISTORICAL, TRANSLITERATION, FORMER"
        timestamp created_at "Created Timestamp"
        timestamp updated_at "Updated Timestamp"
    }
```

### القيود والفهارس الرئيسية (Constraints & Indexes):
1. **قيد الاسم الحالي الواحد لكل لغة (One CURRENT Name per Village & Language):**
   - مؤشر فريد جزئي: `UNIQUE (village_id, language) WHERE (type = 'CURRENT')`.
2. **قيد عدم تكرار الاسم في نفس القرية واللغة والنوع:**
   - مؤشر فريد مركب: `UNIQUE (village_id, language, type, LOWER(name))`.
3. **تطبيع الأسماء والبحث السريع:**
   - دعم البحث غير الحساس لحالة الأحرف باستخدام PostgreSQL `ILIKE` عبر كافة الفئات الـ 5: `CURRENT`, `ALTERNATIVE`, `HISTORICAL`, `TRANSLITERATION`, `FORMER`.
4. **تكامل المحافظات مع جهاز الإحصاء المركزي الفلسطيني (PCBS):**
   - 16 محافظة فلسطينية معرّفة بمعرفات UUID ثابتة وموثوقة.

---

## 3. معايير الـ API الموحدة (Standard API Conventions)

### كود الحالة واستجابة النجاح (Standard Success Response):
* `200 OK`: للعمليات الناجحة (جلب، تعديل).
* `201 Created`: عند إنشاء مورد جديد بنجاح.
* `204 No Content`: عند الحذف الناجح (بدون Body).

```json
{
  "success": true,
  "data": { ... },
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalItems": 50,
    "totalPages": 3
  }
}
```

### استجابة الخطأ الموحدة (Standard Error Response):
* `400 Bad Request`: فشل التحقق من صحة المدخلات (`VALIDATION_ERROR`).
* `404 Not Found`: المورد المطلوب غير موجود (`VILLAGE_NOT_FOUND`, `GOVERNORATE_NOT_FOUND`).
* `409 Conflict`: تعارض بالبيانات مثل تكرار الاسم في نفس المحافظة (`VILLAGE_ALREADY_EXISTS`, `VILLAGE_NAME_ALREADY_EXISTS`).
* `500 Internal Server Error`: خطأ داخلي مع حجب كامل للتفاصيل الحساسة وتسجيلها في الـ Logger.

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "path": "body.currentNameAr",
        "message": "Arabic name must contain Arabic characters"
      }
    ]
  }
}
```

---

## 3. التوثيق التفصيلي لمسارات القرى الأساسية (Village Core Endpoints)

### 1. جلب قائمة القرى مع الفلترة والترتيب والصفحات
* **المسار:** `GET /api/v1/villages`
* **معاملات الاستعلام (Query Parameters):**
  * `page` (number, default: `1`): رقم الصفحة.
  * `limit` (number, default: `20`, max: `100`): عدد العناصر في الصفحة.
  * `search` (string, optional): بحث بالاسم باستخدام مطابقة المقاطع غير الحساسة لحالة الأحرف (Case-insensitive Substring Matching via PostgreSQL `ILIKE`). يدعم البحث عبر كافة فئات الأسماء الخمس المعتمدة (الاسم العربي الحالي، الإنجليزي الحالي، الأسماء البديلة، الأسماء التاريخية، النقحرة الصوتية، والأسماء القديمة/السابقة: `CURRENT`, `ALTERNATIVE`, `HISTORICAL`, `TRANSLITERATION`, `FORMER`)، مع حماية وهروب كامل للرموز الخاصة (`%`, `_`, `\`).
  * `governorateId` (uuid, optional): فلترة حسب المحافظة.
  * `sort` (enum: `name` | `createdAt` | `updatedAt`, default: `name`): حقل الترتيب.
  * `order` (enum: `asc` | `desc`, default: `asc`): اتجاه الترتيب.

### 2. إضافة قرية جديدة
* **المسار:** `POST /api/v1/villages`
* **جسم الطلب (Request Body):**
```json
{
  "currentNameAr": "عرابة",
  "currentNameEn": "Arraba",
  "nameOrigin": "من السريانية عَرّابَا وتعني البرية أو المنطقة الخصبة.",
  "governorateId": "10000000-0000-4000-8000-000000000001"
}
```
* **الحالة:** `201 Created`

### 3. جلب تفاصيل قرية بالمعرّف
* **المسار:** `GET /api/v1/villages/:id`
* **الحالة:** `200 OK` (أو `404 Not Found`)

### 4. تعديل جزئي على بيانات قرية
* **المسار:** `PATCH /api/v1/villages/:id`
* **جسم الطلب (Request Body):** (يمكن إرسال حقل واحد على الأقل للتعديل الجزئي):
```json
{
  "currentNameEn": "Arrabah",
  "nameOrigin": "توثيق تاريخي معدل"
}
```
* **الحالة:** `200 OK`

### 5. حذف قرية
* **المسار:** `DELETE /api/v1/villages/:id`
* **الحالة:** `204 No Content`

---

## 4. مسارات إدارة الأسماء الإضافية والتاريخية (Village Names Management)

* **جلب الأسماء الثانوية والتاريخية:** `GET /api/v1/villages/:id/names`
* **إضافة اسم جديد (تاريخي، بديل، حرفي، قديم):** `POST /api/v1/villages/:id/names`
  ```json
  {
    "name": "السامرة",
    "language": "ar",
    "type": "HISTORICAL"
  }
  ```
  *الأنواع المسموح بها في الإدارة:* `ALTERNATIVE`, `HISTORICAL`, `TRANSLITERATION`, `FORMER`.
* **تعديل اسم:** `PATCH /api/v1/villages/:id/names/:nameId`
* **حذف اسم:** `DELETE /api/v1/villages/:id/names/:nameId` (`204 No Content`)

---

## 5. نظام التتبع والتسجيل والأمان (Logging & Security Infrastructure)
* **التحقق من Request ID وحدود الثقة:** يقوم Middleware بتدقيق ترويسة `x-request-id` القادمة من العميل؛ حيث يقبل فقط المعرفات الآمنة المقيدة بطول أقصى 128 حرفاً وتتكون من أحرف وأرقام ورموز آمنة، بينما يرفض الحروف الخاصة والمسافات ومحاولات حقن CR/LF ويولد بدلاً منها معرّف UUID آمن.
* **حجب وتعقيم البيانات الحساسة (Redaction):**
  * تعقيم الروابط `sanitizeUrl`: يتم فحص معاملات الاستعلام (Query Parameters) واستبدال أي قيم حساسة (مثل: `password`, `token`, `access_token`, `refresh_token`, `authorization`, `secret`, `api_key`, `jwt`) بالقيمة `[REDACTED]` مع الحفاظ على المعاملات الآمنة.
  * تعقيم الكائنات `sanitizeLogData`: حجب كامل للحقول الحساسة مع معالجة الكائنات الدائرية `[CIRCULAR]`.
* **قاعدة البيانات والاتساق:**
  - تطبيع الأسماء وفهرسة الحالات غير الحساسة للأحرف عبر PostgreSQL Functional Index.
  - ضمان اتساق عدم التكرار على مستوى المعاملات `SERIALIZABLE` مع فحص الازدواجية في المحافظة الواحدة.
