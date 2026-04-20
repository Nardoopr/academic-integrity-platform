# 🔧 Пайдалы командалар

[[How-To-Run|← Қалай іске қосу]]

## Maven

```bash
# Clean build
mvn clean package

# Run
mvn spring-boot:run

# Run without tests
mvn spring-boot:run -DskipTests

# Dependency tree
mvn dependency:tree

# Update dependencies
mvn versions:display-dependency-updates
```

## Java (standalone)

```bash
# Run built JAR
java -jar target/platform-0.0.1-SNAPSHOT.jar

# With custom port
java -jar target/platform-0.0.1-SNAPSHOT.jar --server.port=9090

# With custom DB password
DB_PASSWORD=mypass java -jar target/platform-0.0.1-SNAPSHOT.jar
```

## PostgreSQL

```bash
# Connect
psql -U postgres -d academic_db

# Backup
pg_dump -U postgres academic_db > backup.sql

# Restore
psql -U postgres academic_db < backup.sql

# Drop & recreate
psql -U postgres -c "DROP DATABASE academic_db"
psql -U postgres -c "CREATE DATABASE academic_db"
```

## Git

```bash
git status
git add .
git commit -m "message"
git push origin main

# Tag release
git tag -a v1.0 -m "Diploma defense version"
git push origin v1.0
```

## Python (ML)

```bash
# Virtual env
cd ml
python -m venv venv
venv\Scripts\activate  # Windows
source venv/bin/activate  # Linux/Mac

# Install
pip install -r requirements.txt

# Train essay
python train/train_essay_bert.py

# Train code
python train/train_code_logreg.py

# Export
python export/export_essay_to_onnx.py
python export/export_code_to_onnx.py

# Evaluate
python eval/metrics.py
```

## Node.js (DOCX/PPTX генерация)

```bash
cd thesis
npm install
node generate_thesis.js        # DOCX
node generate_presentation.js  # PPTX
node take_screenshots.js       # UI screenshots
```

## curl (API testing)

```bash
# Public
curl http://localhost:8080/login

# Login
curl -c cookies.txt -X POST http://localhost:8080/login \
  -d "username=student@test.com&password=student123&_csrf=..."

# Authenticated
curl -b cookies.txt http://localhost:8080/student/dashboard
```

## Windows процесс

```cmd
# Портты кім ұстап тұр?
netstat -ano | findstr :8080

# Процесті өлтіру
taskkill /PID <PID> /F

# Java процестерін көру
jps -l
```

## Docker (болашақта)

```bash
# Build
docker build -t academic-platform .

# Run
docker run -p 8080:8080 academic-platform

# docker-compose
docker-compose up -d
docker-compose down
```

#resources #commands
