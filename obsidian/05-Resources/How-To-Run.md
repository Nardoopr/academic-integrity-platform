# 🚀 Қалай іске қосу және тестілеу

[[00-Index/Home|← Басты]]

## ⚡ Жылдам іске қосу (күнделікті жұмыс)

### 1. PostgreSQL жұмыс істеп тұр ма тексеру

**PowerShell-де:**
```powershell
Get-Service postgresql*
```
Күтілетін жауап: `Status: Running`. Егер `Stopped` болса:
```powershell
Start-Service postgresql-x64-18
```
(Нөмір — сіздің Postgres нұсқаңыз, әдетте 17 немесе 18.)

**Альтернатива cmd-да:**
```cmd
sc query | findstr /i postgres
net start postgresql-x64-18
```

### 2. DB_PASSWORD айнымалысын орнату

> ⚠️ **МАҢЫЗДЫ:** `application.properties` файлында пароль енді ЖОҚ —
> қауіпсіздік үшін environment variable арқылы беріледі.

**PowerShell-де (ағымдағы терминал үшін ғана):**
```powershell
$env:DB_PASSWORD="nartau456"
```

**cmd-да:**
```cmd
set DB_PASSWORD=nartau456
```

**Тұрақты түрде (Windows-қа бір рет):**
```powershell
[Environment]::SetEnvironmentVariable("DB_PASSWORD", "nartau456", "User")
```
Содан кейін терминалды қайта ашу керек.

### 3. Spring Boot іске қосу

```powershell
cd D:\github\academic-integrity-platform
mvn spring-boot:run
```

> **Егер `.\mvnw.cmd` "Cannot start maven from wrapper" қатесін берсе** —
> жүйеде `powershell` PATH-та жоқ. Шешімі:
> ```powershell
> $env:Path += ";C:\Windows\System32\WindowsPowerShell\v1.0"
> ```
> Немесе жай ғана `mvn spring-boot:run` пайдалану (системалық Maven).

Күтілетін лог:
```
Started AcademicApplication in X.XXX seconds
Tomcat started on port 8080
```

### 4. Браузерде ашу

**URL:** http://localhost:8080

**Тест аккаунттары** (`DataInitializer.java` автоматты жасайды):

| Рөл     | Email              | Пароль     |
| ------- | ------------------ | ---------- |
| Admin   | admin@platform.com | admin123   |
| Teacher | teacher@test.com   | teacher123 |
| Student | student@test.com   | student123 |

### 5. Қалай тоқтату

Терминалда `Ctrl + C` басу — Spring Boot корректно жабылады.

---

## 🧪 Платформаны қалай тестілеу

### A. Қолмен функционалдық тест (қорғау алдында міндетті!)

#### Student flow
1. http://localhost:8080 ашу → **Кіру** түймесі
2. `student@test.com / student123` енгізу
3. Dashboard-та тапсырмалар тізімі көрінеді ме?
4. Бір тапсырманы ашып, **Жұмысты тапсыру** батырмасын басу
5. Мысал ретінде мына мәтіннің біреуін тапсыру:
   - **Адам жазған (human, essay):** Вики-педиядан кез-келген абзац көшіру
   - **AI жазған (эссе):** ChatGPT-ден «write a 300-word essay about...» сұрау
   - **Адам жазған (код):** GitHub-тан Python функциясы
   - **AI жазған (код):** ChatGPT-ге «write a Python function that...» сұрау
6. Submit-тен кейін Dashboard-та нәтиже көрсетіледі ме? (AI probability %, feedback)
7. `student/profile` → барлық тапсырылған жұмыстар тарихы

#### Teacher flow
1. Logout → `teacher@test.com / teacher123`
2. Dashboard: өз тапсырмаларын көру
3. **Жаңа тапсырма жасау** → Title + Description + Subject
4. **Submissions** парақшасы → студенттердің жұмыстарын көру
5. AI probability көрсетіліп тұрғанын тексеру

#### Admin flow
1. Logout → `admin@platform.com / admin123`
2. Dashboard: статистика (студенттер саны, teacher саны, submissions саны)

### B. Edge-cases (оппонент сұрауы мүмкін)

Мыналарды тексеріп көру:
- ✅ **Қысқа мәтін** (< 50 символ) — қате хабарлама бар ма?
- ✅ **Бос форма** — валидация жұмыс істей ме?
- ✅ **Қайта тапсыру** — "Работа уже сдана" қатесін береді ме?
- ✅ **Орыс/қазақ тілінде мәтін** — Essay моделі тек ағылшынмен жұмыс істейтінін ескеру
- ✅ **Басқа рөлге өту** — student teacher-ға кіре ала ма? (керек емес — Spring Security бұғаттайды)
- ✅ **Logout + қайта кіру** — session жұмыс істейді ме?

### C. ML-сапасын тексеру (Essay Detector)

Белгілі ағылшын мәтіндерді тапсырып нәтижені бақылау:

| Мәтін түрі | Күтілетін P(AI) |
|-----------|-----------------|
| Википедия абзацы | < 20% |
| Жеке email/блог постты | < 30% |
| ChatGPT/Claude-тен «explain...» жауабы | > 80% |
| GPT-4 эссе 300 сөз | > 85% |

### D. Стресс-тест (бар болса)

```bash
bash stress_test.sh
```
Күтілетін нәтиже: **18/18 тест өтті**. Нәтижелер [[Stress-Test-Results]]-та.

### E. Автоматты тест (mvn test)

```powershell
$env:DB_PASSWORD="nartau456"
mvn test
```

> ⚠️ Қазір бар тек 1 smoke test (`AcademicApplicationTests.contextLoads`).
> Ол Spring контекст көтеріле алатынын тексереді, PostgreSQL қосулы болуы керек.

---

## 🛠️ Алғашқы орнату (бастапқыдан)

### Алдын ала талаптар
- Java 17+ (OpenJDK немесе Oracle)
- PostgreSQL 14+ (тест жасалғаны — 18.3)
- Maven 3.8+
- Git

### Қадамдар

```powershell
# 1. Клондау
git clone https://github.com/Nardoopr/academic-integrity-platform.git
cd academic-integrity-platform

# 2. PostgreSQL-де базаны жасау (pgAdmin-де немесе psql-де)
# Databases → Create → Database → name: academic_db → Save

# 3. DB_PASSWORD айнымалысын орнату (жоғарыдан қараңыз)
$env:DB_PASSWORD="nartau456"

# 4. ONNX модельдер орнында ма тексеру
dir src\main\resources\models
# essay_model.onnx, code_model.onnx, essay_tokenizer/ болу керек

# 5. Іске қосу
mvn spring-boot:run
```

`DataInitializer.java` автоматты түрде жасайды:
- 3 тест аккаунт
- 1 топ (ВТиПО-47)
- 4 демо-тапсырма

---

## 🐛 Жиі кездесетін қателер

### `The server requested SCRAM-based authentication, but no password was provided`

**Себебі:** `DB_PASSWORD` орнатылмаған. Көбінесе жаңа терминал ашылған кезде.

**Шешімі:** `$env:DB_PASSWORD="nartau456"` терминалда орындау.

### `"powershell" не является внутренней или внешней командой`

**Себебі:** `mvnw.cmd` ішінде powershell шақырылады, бірақ PATH-та жоқ.

**Шешімдер:**
- `mvn spring-boot:run` (системалық Maven) пайдалану
- Немесе PATH-ке қосу:
  ```powershell
  $env:Path += ";C:\Windows\System32\WindowsPowerShell\v1.0"
  ```

### `Port 8080 in use`

```powershell
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

### `Could not connect to PostgreSQL` / `Connection refused`

```powershell
Get-Service postgresql*       # Status=Running болу керек
Start-Service postgresql-x64-18
```

pgAdmin арқылы қосылыс тексеру — егер pgAdmin қосылса, Spring де қосылу керек.

### `password authentication failed for user "postgres"`

Пароль қате. pgAdmin-де қай паролды пайдаланасыз — сол пароль `DB_PASSWORD`-та болу керек.

### Hibernate schema қатесі

`application.properties`:
```
spring.jpa.hibernate.ddl-auto=update
```
Егер схема бұзылса — `create-drop` қойып, бір рет қосып, қайта `update`-ке қайтару.

### ONNX модельдер жоқ

`src/main/resources/models/` ішінде `essay_model.onnx` және `code_model.onnx` болу керек. Жоқ болса — қайта оқыту:
```powershell
cd ml
python train/train_essay_bert.py
python export/export_essay_to_onnx.py
python train/train_code_logreg.py
python export/export_code_to_onnx.py
```

> Модельдер табылмаса, қосымша `SubmissionAnalysisService` soft-fail режимде жұмыс істейді — submissions сақталады, бірақ AI-talдау болмайды.

---

## 📄 Диплом және презентация генерациясы

### DOCX / PPTX
```powershell
cd thesis
node generate_thesis.js        # → thesis/diplomdyk_zhumys.docx
node generate_presentation.js  # → thesis/presentation.pptx
```

### Screenshot-тар (презентация үшін)
```powershell
cd thesis
node take_screenshots.js       # → thesis/screenshots/01_*.png
```

> Платформаны алдымен http://localhost:8080-да іске қосу керек!

---

## 🎯 Қорғау алдындағы минималды тест-сценарий

15 минутта өтуге болады:

1. ✅ `Get-Service postgresql*` → Running
2. ✅ `$env:DB_PASSWORD="nartau456"` → `mvn spring-boot:run` → Started
3. ✅ http://localhost:8080 ашылды
4. ✅ 3 рөлге де кіру жұмыс істеді
5. ✅ Student human эссе тапсырды → P(AI) < 20%
6. ✅ Student AI эссе тапсырды → P(AI) > 80%
7. ✅ Student Python адам кодын тапсырды → P(AI) < 30%
8. ✅ Student Python AI кодын тапсырды → P(AI) > 70%
9. ✅ Teacher submissions-те нәтижелерді көрді
10. ✅ Admin dashboard статистика көрсетті
11. ✅ `Ctrl+C` → жұмыс тоқтады

Бәрі ✅ болса — қорғауға дайынсыз.

#resources #howto #testing
