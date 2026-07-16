package com.academic.platform.service;

import com.academic.platform.ml.ModelResourceLoader;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты канала авторства (Burrows' Delta). Требуют
 * authorship_calibration.json в classpath (закоммичен) — не скипаются.
 */
class AuthorshipServiceTest {

    private static AuthorshipService service;

    // Фикстуры 1:1 с calibrate_authorship.py (паритет токенизации и математики)
    private static final String FIX_A =
            ("The results of the study indicate that social media usage among teenagers has increased "
                    + "dramatically over the past decade, and it is clear that this trend will continue "
                    + "in the future. ").repeat(6);
    private static final String FIX_B =
            ("Honestly I just think we spend way too much time online these days, you know? Like my "
                    + "little brother is glued to his phone all day and it kind of worries me a lot. ").repeat(6);

    @BeforeAll
    static void setUp() {
        service = new AuthorshipService(
                new ModelResourceLoader(new DefaultResourceLoader()),
                "classpath:models/authorship_calibration.json");
        service.init();
    }

    @Test
    void matchesPythonReferenceDelta() {
        Assumptions.assumeTrue(service.isAvailable());
        double[] za = service.zVector(FIX_A);
        double[] zb = service.zVector(FIX_B);
        assertNotNull(za);
        assertNotNull(zb);
        // эталон из calibrate_authorship.py: delta=1.139043, p_same=0.026240
        assertEquals(1.139043, AuthorshipService.delta(za, zb), 1e-4);
    }

    @Test
    void sameStyleScoresHigherThanDifferentStyle() {
        Assumptions.assumeTrue(service.isAvailable());
        // «прошлые работы» в формальном стиле
        List<String> priors = List.of(FIX_A, FIX_A + " Moreover, the data suggests further growth.");

        AuthorshipService.AuthorshipResult same = service.assess(FIX_A, priors);
        AuthorshipService.AuthorshipResult diff = service.assess(FIX_B, priors);
        assertNotNull(same);
        assertNotNull(diff);
        assertTrue(same.pSameAuthor() > diff.pSameAuthor(),
                "same-style must score higher: " + same.pSameAuthor() + " vs " + diff.pSameAuthor());
        assertEquals(2, same.priorCount());
    }

    @Test
    void abstainsWithoutEnoughHistory() {
        Assumptions.assumeTrue(service.isAvailable());
        assertNull(service.assess(FIX_A, List.of()), "no history -> null");
        assertNull(service.assess(FIX_A, List.of(FIX_B)), "1 prior < MIN_PRIORS -> null");
        assertNull(service.assess(FIX_A, List.of("too short", "also short")),
                "priors below min tokens are unusable -> null");
        assertNull(service.assess("Short new text.", List.of(FIX_A, FIX_B)),
                "short new text -> null");
    }

    @Test
    void medianIsRobust() {
        assertEquals(2.0, AuthorshipService.median(new double[]{1, 2, 100}), 1e-9);
        assertEquals(1.5, AuthorshipService.median(new double[]{1, 2}), 1e-9);
    }
}
