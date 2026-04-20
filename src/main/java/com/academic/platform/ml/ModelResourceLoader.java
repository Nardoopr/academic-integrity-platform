package com.academic.platform.ml;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/**
 * Утилита загрузки ONNX-моделей и токенизаторов из classpath/файловой системы.
 *
 * ONNX Runtime принимает byte[], так что модели мы читаем в память.
 * DJL HuggingFaceTokenizer требует Path к директории — для classpath-ресурсов
 * извлекаем токенизатор во временную папку при первом обращении.
 */
@Slf4j
@Component
public class ModelResourceLoader {

    private final ResourceLoader resourceLoader;
    private final PathMatchingResourcePatternResolver patternResolver;

    public ModelResourceLoader(ResourceLoader resourceLoader) {
        this.resourceLoader = resourceLoader;
        this.patternResolver = new PathMatchingResourcePatternResolver(resourceLoader);
    }

    /** Читает ONNX-файл в byte[]. Возвращает null если ресурс не существует. */
    public byte[] loadBytesOrNull(String location) {
        try {
            Resource res = resourceLoader.getResource(location);
            if (!res.exists()) {
                return null;
            }
            try (InputStream in = res.getInputStream()) {
                return in.readAllBytes();
            }
        } catch (IOException e) {
            log.warn("Failed to load {}: {}", location, e.getMessage());
            return null;
        }
    }

    /**
     * Извлекает директорию токенизатора (HuggingFace) во временную папку и
     * возвращает её Path. Нужно потому что DJL HuggingFaceTokenizer требует
     * реальные файлы на диске. Возвращает null если ресурсы не найдены.
     */
    public Path extractTokenizerDir(String classpathDir, String prefix) {
        try {
            // classpathDir вида "classpath:models/essay_tokenizer"
            String normalized = classpathDir.endsWith("/") ? classpathDir : classpathDir + "/";
            Resource[] resources = patternResolver.getResources(normalized + "*");
            if (resources.length == 0) {
                return null;
            }
            Path tempDir = Files.createTempDirectory(prefix);
            tempDir.toFile().deleteOnExit();
            for (Resource res : resources) {
                String filename = res.getFilename();
                if (filename == null || filename.isEmpty()) continue;
                Path target = tempDir.resolve(filename);
                try (InputStream in = res.getInputStream()) {
                    Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
                }
                target.toFile().deleteOnExit();
            }
            return tempDir;
        } catch (IOException e) {
            log.warn("Failed to extract tokenizer {}: {}", classpathDir, e.getMessage());
            return null;
        }
    }
}
