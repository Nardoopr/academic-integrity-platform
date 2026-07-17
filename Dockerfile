# Academic Integrity Platform — production image
#
# ВАЖНО: ONNX-модели (src/main/resources/models/*.onnx + токенизаторы) в git
# не версионируются. Собирайте образ на машине, где модели лежат в
# src/main/resources/models/ (см. ml/README.md) — они запекаются в JAR.
# Без моделей приложение поднимется в режиме "детекция недоступна".

# ---------- build stage ----------
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Кэшируем зависимости отдельным слоем
COPY pom.xml ./
RUN mvn -q dependency:go-offline

COPY src ./src
RUN mvn -q package -DskipTests

# ---------- runtime stage ----------
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app

RUN useradd --system --uid 1001 appuser
USER appuser

COPY --from=build /app/target/*.jar app.jar

# ONNX-модели грузятся в heap как byte[] (~400MB) + нативная память ORT;
# 1.5g heap — безопасный дефолт, переопределяется через JAVA_OPTS
ENV JAVA_OPTS="-Xmx1536m"

EXPOSE 8080
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
