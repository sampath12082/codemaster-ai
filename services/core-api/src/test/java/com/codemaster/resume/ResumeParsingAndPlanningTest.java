package com.codemaster.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ResumeParsingAndPlanningTest {

    private static final QuestionCatalog CATALOG = QuestionCatalog.fromDirectory(Path.of("../../content"), false);
    private final ResumeInterviewPlanner planner = new ResumeInterviewPlanner(CATALOG);

    // ---- text extraction ----

    @Test
    void pdf_and_docx_give_the_same_resume_text() throws IOException {
        String fromPdf = ResumeTextExtractor.extract(ResumeFixtures.validPdf(), FileKind.PDF);
        String fromDocx = ResumeTextExtractor.extract(ResumeFixtures.validDocx(), FileKind.DOCX);
        for (String text : List.of(fromPdf, fromDocx)) {
            assertThat(text).contains("Asha Verma", "Technical Skills", "Ledger Reconciliation Service",
                    "Moved the settlement pipeline to Kafka and cut latency by 60%");
        }
    }

    // ---- structure ----

    @Test
    void the_four_sections_are_read_from_a_resume() throws IOException {
        ResumeProfile profile = ResumeStructurer.parse(ResumeTextExtractor.extract(ResumeFixtures.validDocx(), FileKind.DOCX));

        assertThat(profile.skills()).contains("Java", "Kotlin", "SQL", "Spring Boot", "Hibernate", "JPA", "Kafka", "AWS",
                "S3", "SQS", "Docker", "Kubernetes");
        assertThat(profile.skills()).doesNotContain("Languages", "Frameworks");
        assertThat(profile.experience()).extracting(ResumeProfile.Entry::title)
                .containsExactly("Lead Engineer, Northwind Payments", "Software Engineer, Contoso Retail");
        assertThat(profile.experience().get(0).details()).contains("2019 - Present",
                "Built microservices on Spring Boot that process 2M payments a day");
        assertThat(profile.projects()).extracting(ResumeProfile.Entry::title)
                .containsExactly("Ledger Reconciliation Service", "Inventory Cache");
        assertThat(profile.education()).extracting(ResumeProfile.Entry::title)
                .containsExactly("B.Tech Computer Science, National Institute of Technology, 2014");
        assertThat(profile.technologies()).contains("Java", "Spring Boot", "Kafka", "AWS", "Microservices", "OAuth", "JWT",
                "REST", "Redis");
        assertThat(profile.technologies()).doesNotContain("Spring", "Python", "Angular");
        assertThat(profile.yearsOfExperience()).isEqualTo(9);
    }

    @Test
    void years_come_from_date_ranges_when_the_resume_does_not_state_them() {
        String text = "Experience\nBackend Developer, Acme\n2016 - 2020\n- Built things\nQA Engineer, Beta\n2020 - 2022\n";
        assertThat(ResumeStructurer.parse(text).yearsOfExperience()).isEqualTo(6);
    }

    @Test
    void inline_skill_headings_and_unlabelled_text_are_handled() {
        ResumeProfile profile = ResumeStructurer.parse("Skills: Python, Django | PostgreSQL\nInterests\nChess and hiking");
        assertThat(profile.skills()).containsExactly("Python", "Django", "PostgreSQL");
        assertThat(profile.technologies()).contains("Python", "Django", "PostgreSQL");
    }

    @Test
    void text_with_nothing_recognisable_gives_an_empty_profile() {
        assertThat(ResumeStructurer.parse("Hello there.\nNothing useful here.").isEmpty()).isTrue();
    }

    // ---- planning ----

    @Test
    void the_plan_follows_the_candidates_stack_and_asks_about_their_projects() throws IOException {
        ResumeProfile profile = ResumeStructurer.parse(ResumeTextExtractor.extract(ResumeFixtures.validPdf(), FileKind.PDF));
        ResumeInterviewPlanner.Plan plan = planner.plan(profile);

        assertThat(plan.seniority()).isEqualTo("SENIOR");
        assertThat(plan.questionIds()).hasSize(ResumeInterviewPlanner.QUESTION_COUNT).doesNotHaveDuplicates();
        assertThat(plan.note()).isNull();
        List<QuestionView> questions = plan.questionIds().stream().map(id -> CATALOG.find(id).orElseThrow()).toList();
        assertThat(questions).extracting(QuestionView::technology)
                .allMatch(t -> List.of("JAVA", "SPRING_BOOT", "AWS", "DISTRIBUTED_SYSTEMS").contains(t));
        assertThat(questions).extracting(QuestionView::technology).contains("SPRING_BOOT");
        assertThat(plan.codingExerciseIds()).hasSizeGreaterThanOrEqualTo(ResumeInterviewPlanner.MIN_CODING);
        assertThat(plan.questionIds()).containsAll(plan.codingExerciseIds());
        assertThat(plan.followUps()).extracting(ResumeInterviewPlanner.FollowUp::basis)
                .contains("Project", "Experience", "Skill");
        assertThat(plan.followUps()).extracting(ResumeInterviewPlanner.FollowUp::prompt)
                .anyMatch(p -> p.contains("Ledger Reconciliation Service"))
                .anyMatch(p -> p.contains("Northwind Payments"));
    }

    @Test
    void the_same_resume_always_gives_the_same_plan() {
        ResumeProfile profile = ResumeStructurer.parse(String.join("\n", ResumeFixtures.RESUME_LINES));
        assertThat(planner.plan(profile)).isEqualTo(planner.plan(profile));
    }

    @Test
    void different_stacks_give_different_questions() {
        ResumeProfile aws = ResumeStructurer.parse("Skills\nAWS, EC2, S3, Lambda, SQS, CloudFormation\n");
        ResumeProfile python = ResumeStructurer.parse("Skills\nPython, Django, Flask\n");
        assertThat(planner.plan(aws).questionIds()).isNotEqualTo(planner.plan(python).questionIds());
        assertThat(planner.plan(aws).questionIds().stream().map(id -> CATALOG.find(id).orElseThrow().technology()))
                .contains("AWS");
    }

    @Test
    void junior_resumes_get_easier_questions_than_senior_ones() {
        ResumeProfile junior = ResumeStructurer.parse("Skills\nJava\nExperience\nIntern, Acme\n2025 - 2026\n");
        ResumeProfile senior = ResumeStructurer.parse("Skills\nJava\n10 years of experience\n");
        assertThat(planner.plan(junior).seniority()).isEqualTo("JUNIOR");
        assertThat(planner.plan(senior).seniority()).isEqualTo("SENIOR");
        assertThat(score(planner.plan(junior))).isLessThanOrEqualTo(score(planner.plan(senior)));
    }

    private static int score(ResumeInterviewPlanner.Plan plan) {
        Map<String, Integer> rank = Map.of("EASY", 1, "MEDIUM", 2, "HARD", 3);
        return plan.questionIds().stream().mapToInt(id -> rank.getOrDefault(CATALOG.find(id).orElseThrow().difficulty(), 2)).sum();
    }

    @Test
    void an_unrecognised_stack_falls_back_to_a_general_java_set_and_says_so() {
        ResumeProfile profile = ResumeStructurer.parse("Experience\nBaker, Corner Shop\n- Made bread\n");
        ResumeInterviewPlanner.Plan plan = planner.plan(profile);
        assertThat(plan.note()).contains("general Java set");
        assertThat(plan.questionIds()).isNotEmpty();
        assertThat(plan.questionIds().stream().map(id -> CATALOG.find(id).orElseThrow().technology())).containsOnly("JAVA");
    }

    // ---- storage ----

    @Test
    void storage_writes_only_generated_names_inside_its_directory(@TempDir Path root) throws IOException {
        SafeResumeStorage storage = new SafeResumeStorage(root.resolve("resumes"));
        byte[] pdf = ResumeFixtures.validPdf();
        String key = storage.store(pdf, FileKind.PDF);

        assertThat(key).matches("[0-9a-f-]{36}\\.pdf");
        assertThat(storage.exists(key)).isTrue();
        assertThat(storage.read(key)).isEqualTo(pdf);
        try (var files = Files.list(storage.root())) {
            assertThat(files.map(p -> p.getFileName().toString())).containsExactly(key);
        }
        storage.delete(key);
        assertThat(storage.exists(key)).isFalse();
    }

    @Test
    void storage_refuses_keys_that_could_leave_its_directory(@TempDir Path root) {
        SafeResumeStorage storage = new SafeResumeStorage(root);
        for (String bad : List.of("../../malicious.pdf", "..\\..\\evil.pdf", "/etc/passwd", "resume.pdf",
                "00000000-0000-0000-0000-000000000000.exe", "00000000-0000-0000-0000-000000000000.pdf/../../x.pdf", "")) {
            assertThatThrownBy(() -> storage.read(bad)).as(bad).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> storage.delete(bad)).as(bad).isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    void docx_paragraphs_come_out_one_per_line() throws IOException {
        byte[] docx = ResumeFixtures.docx(List.of("Skills", "Java, Spring Boot"));
        assertThat(ResumeTextExtractor.extract(docx, FileKind.DOCX)).isEqualTo("Skills\nJava, Spring Boot");
    }
}
