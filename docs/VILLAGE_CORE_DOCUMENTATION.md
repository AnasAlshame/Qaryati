# منصة قرMass - منصة المعرفة للقرى الفلسطينية (Qaryati Platform)
## توثيق الشخص الأول: إعداد المشروع وموديل القرى الأساسي (Project Setup & Village Core)

---

## 1. نظرة عامة على النظام (System Overview & Architecture)
تم بناء المشروع باستخدام بنية معمارية طبقية واضحة ومفصولة (Layered Architecture):

```
HTTP Request
     │
     ▼
[Routes] ──(Validation via Zod)──► [Controllers]
                                         │
                                         ▼
                                    [Services] (Business Logic)
                                         │
                                         ▼
                                  [Repositories] (Data Access)
                                         │
                                         ▼
                                   [Sequelize ORM]
                                         │
                                         ▼
                              [PostgreSQL 16 Database]
```

### بنية المجلدات (Folder Structure):
* `src/config/`: إعدادات البيئة وقاعدة البيانات (`database.ts`, `env.ts`).
* `src/models/`: نماذج الجداول (`Village`, `VillageName`, `Governorate`).
* `src/repositories/`: دوال التعامل المباشر مع قاعدة البيانات والـ Queries.
* `src/services/`: منطق العمل (Business Logic) والتحقق والتنسيق.
* `src/controllers/`: استقبال الـ HTTP Requests وإرجاع الـ Responses.
* `src/routes/`: تعريف المسارات والربط مع الـ Middleware.
* `src/validators/`: مخططات التحقق من صحة المدخلات باستخدام Zod.
* `src/errors/` & `src/middleware/`: المعالجة المركزية للأخطاء والتحقق.
* `migrations/`: ملفات بناء الجداول والتعديلات على قاعدة البيانات.
* `seeders/`: ملفات البيانات الأولية (المحافظات والقرى النموذجية).
* `tests/`: اختبارات الوحدة (Unit Tests) واختبارات التكامل (Integration Tests).

---

## 2. النمط القياسي للـ API (API Conventions)

### صيغة الرد الناجح (Standard Success Response):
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

### صيغة الخطأ الموحدة (Standard Error Response):
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [ ... ]
  }
}
```

---

## 3. توثيق الـ Endpoints الخاصة بالقرى (`/api/v1/villages`)

### 1. جلب قائمة القرى (List Villages with Pagination & Filtering)
* **المسار:** `GET /api/v1/villages`
* **معاملات الاستعلام (Query Parameters):**
  * `page`: رقم الصفحة (الافتراضي: 1)
  * `limit`: عدد النتائج بالصفحة (الافتراضي: 20، الحد الأقصى: 100)
  * `search`: بحث بالاسم (يدعم الاسم العربي، الإنجليزي، الأسماء التاريخية، البديلة)
  * `governorateId`: فلترة حسب المحافظة (UUID)
  * `sortBy`: حقل الترتيب (`createdAt` أو `name`)
  * `sortOrder`: اتجاه الترتيب (`ASC` أو `DESC`)

### 2. إضافة قرية جديدة (Create Village)
* **المسار:** `POST /api/v1/villages`
* **جسم الطلب (Request Body):**
```json
{
  "currentNameAr": "صفورية",
  "currentNameEn": "Saffuriya",
  "nameOrigin": "من الكلمة السريانية صفرا وتعني الصباح والجمال وعصفور الجليل.",
  "governorateId": "10000000-0000-4000-8000-000000000001"
}
```

### 3. جلب تفاصيل قرية (Get Village by ID)
* **المسار:** `GET /api/v1/villages/:id`
* **الرد (Response):** يعيد تفاصيل القرية، المحافظة، وقائمة بجميع الأسماء البديلة والتاريخية.

### 4. تعديل قرية (Update Village)
* **المسار:** `PUT /api/v1/villages/:id`
* **جسم الطلب (Request Body):** يمكن تعديل أي من الحقول (`currentNameAr`, `currentNameEn`, `nameOrigin`, `governorateId`).

### 5. حذف قرية (Delete Village)
* **المسار:** `DELETE /api/v1/villages/:id`

---

## 4. مسارات إدارة الأسماء البديلة والتاريخية (Village Names Management)
* `POST /api/v1/villages/:villageId/names`: إضافة اسم بديل أو تاريخي (الأنواع: `ALTERNATIVE`, `HISTORICAL`, `TRANSLITERATION`, `FORMER`).
* `GET /api/v1/villages/:villageId/names`: جلب جميع أسماء القرية.
* `DELETE /api/v1/villages/:villageId/names/:nameId`: حذف اسم بديل/تاريخي.

---

## 5. تشغيل واختبار المشروع محلياً
```bash
# 1. تشغيل بيئة Docker
docker compose up -d

# 2. تشغيل الـ Migrations والـ Seeders
npm run db:migrate
npm run db:seed

# 3. تشغيل جميع الفحوصات (Unit & Integration)
npm run test:village
```
