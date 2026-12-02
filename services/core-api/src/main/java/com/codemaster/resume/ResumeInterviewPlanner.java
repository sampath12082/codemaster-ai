package com.codemaster.resume;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import com.codemaster.resume.ResumeProfile.Entry;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Builds a mock interview from a resume: catalog questions that match the candidate's stack, a coding focus, and
 * follow-up prompts about their own projects and jobs. The selection is a deterministic score, so the same resume
 * always gives the same plan, and no resume text is sent anywhere.
 */
@Component
public class ResumeInterviewPlanner {

    static final int QUESTION_COUNT = 6;
    static final int MIN_CODING = 2;

    private static final Set<String> CODING_TYPES = Set.of("CODING", "SPRING_CHALLENGE", "SQL_EXERCISE");

    /** Which catalog technology a resume term points at. */
    private static final Map<String, String> TERM_TECHNOLOGY = Map.ofEntries(
            Map.entry("java", "JAVA"), Map.entry("kotlin", "JAVA"), Map.entry("scala", "JAVA"),
            Map.entry("multithreading", "JAVA"), Map.entry("streams", "JAVA"), Map.entry("junit", "JAVA"),
            Map.entry("mockito", "JAVA"), Map.entry("maven", "JAVA"), Map.entry("gradle", "JAVA"),
            Map.entry("spring boot", "SPRING_BOOT"), Map.entry("spring", "SPRING_BOOT"),
            Map.entry("spring security", "SPRING_BOOT"), Map.entry("hibernate", "SPRING_BOOT"),
            Map.entry("jpa", "SPRING_BOOT"), Map.entry("rest", "SPRING_BOOT"), Map.entry("jwt", "SPRING_BOOT"),
            Map.entry("oauth", "SPRING_BOOT"),
            Map.entry("aws", "AWS"), Map.entry("ec2", "AWS"), Map.entry("s3", "AWS"), Map.entry("lambda", "AWS"),
            Map.entry("sqs", "AWS"), Map.entry("sns", "AWS"), Map.entry("cloudformation", "AWS"),
            Map.entry("dynamodb", "AWS"),
            Map.entry("microservices", "DISTRIBUTED_SYSTEMS"), Map.entry("kafka", "DISTRIBUTED_SYSTEMS"),
            Map.entry("rabbitmq", "DISTRIBUTED_SYSTEMS"), Map.entry("distributed systems", "DISTRIBUTED_SYSTEMS"),
            Map.entry("event-driven", "DISTRIBUTED_SYSTEMS"), Map.entry("kubernetes", "DISTRIBUTED_SYSTEMS"),
            Map.entry("docker", "DISTRIBUTED_SYSTEMS"),
            Map.entry("sql server", "SQL_SERVER"), Map.entry("sql", "SQL_SERVER"),
            Map.entry("python", "PYTHON"), Map.entry("django", "PYTHON"), Map.entry("flask", "PYTHON"),
            Map.entry("fastapi", "PYTHON"),
            Map.entry("team leadership", "ENGINEERING_MANAGEMENT"), Map.entry("agile", "ENGINEERING_MANAGEMENT"));

    private final QuestionCatalog catalog;

    public ResumeInterviewPlanner(QuestionCatalog catalog) {
        this.catalog = catalog;
    }

    /** A follow-up prompt and the part of the resume it came from. */
    public record FollowUp(String topic, String prompt, String basis) {
    }

    /** The interview chosen for one resume. {@code codingExerciseIds} is the subset of questions that are code. */
    public record Plan(
            String seniority,
            List<String> matchedSkills,
            List<String> questionIds,
            List<String> codingExerciseIds,
            List<FollowUp> followUps,
            String note) {
    }

    public Plan plan(ResumeProfile profile) {
        List<String> terms = matchTerms(profile);
        Map<String, Integer> technologyWeight = technologyWeights(terms);
        String seniority = seniority(profile.yearsOfExperience());
        Set<String> queryTokens = tokens(terms, profile.skills());

        List<QuestionView> pool = catalog.list();
        Map<String, Integer> scores = new HashMap<>();
        for (QuestionView q : pool) {
            int score = technologyWeight.getOrDefault(q.technology(), 0) * 2;
            Set<String> own = new HashSet<>();
            q.skills().forEach(s -> own.addAll(tokenize(s)));
            own.addAll(tokenize(q.title()));
            for (String token : own) {
                if (queryTokens.contains(token)) {
                    score += 3;
                }
            }
            if (score > 0) {
                score += difficultyFit(q.difficulty(), seniority);
            }
            scores.put(q.id(), score);
        }

        String note = null;
        List<QuestionView> ranked = pool.stream()
                .filter(q -> scores.get(q.id()) > 0)
                .sorted(Comparator.<QuestionView>comparingInt(q -> -scores.get(q.id())).thenComparing(QuestionView::id))
                .toList();
        if (ranked.isEmpty()) {
            note = "No technologies were recognised in the resume, so a general Java set was chosen.";
            ranked = pool.stream()
                    .filter(q -> "JAVA".equals(q.technology()))
                    .sorted(Comparator.<QuestionView>comparingInt(q -> -difficultyFit(q.difficulty(), seniority))
                            .thenComparing(QuestionView::id))
                    .toList();
        }

        List<QuestionView> chosen = choose(ranked);
        List<String> ids = chosen.stream().map(QuestionView::id).toList();
        List<String> coding = chosen.stream().filter(ResumeInterviewPlanner::isCoding).map(QuestionView::id).toList();
        return new Plan(seniority, terms.stream().limit(12).toList(), ids, coding, followUps(profile, terms), note);
    }

    /** Takes the best questions, keeping a mix: at most half from one technology, and at least two code questions. */
    private static List<QuestionView> choose(List<QuestionView> ranked) {
        List<QuestionView> chosen = new ArrayList<>();
        Map<String, Integer> perTechnology = new HashMap<>();
        long technologies = ranked.stream().map(QuestionView::technology).distinct().count();
        int cap = technologies > 1 ? QUESTION_COUNT / 2 : QUESTION_COUNT;

        for (QuestionView q : ranked) {
            if (chosen.size() == QUESTION_COUNT) {
                break;
            }
            if (perTechnology.merge(q.technology(), 1, Integer::sum) > cap) {
                continue;
            }
            chosen.add(q);
        }
        long coding = chosen.stream().filter(ResumeInterviewPlanner::isCoding).count();
        for (QuestionView q : ranked) {
            if (coding >= MIN_CODING) {
                break;
            }
            if (isCoding(q) && !chosen.contains(q)) {
                int weakest = lastNonCoding(chosen);
                if (weakest < 0) {
                    break;
                }
                chosen.set(weakest, q);
                coding++;
            }
        }
        return chosen;
    }

    private static int lastNonCoding(List<QuestionView> chosen) {
        for (int i = chosen.size() - 1; i >= 0; i--) {
            if (!isCoding(chosen.get(i))) {
                return i;
            }
        }
        return -1;
    }

    private static boolean isCoding(QuestionView q) {
        return "CODE".equals(q.answerMode()) || CODING_TYPES.contains(q.type());
    }

    private static List<String> matchTerms(ResumeProfile profile) {
        Set<String> terms = new LinkedHashSet<>(profile.technologies());
        terms.addAll(profile.skills());
        return List.copyOf(terms);
    }

    private static Map<String, Integer> technologyWeights(List<String> terms) {
        Map<String, Integer> weights = new HashMap<>();
        for (String term : terms) {
            String technology = TERM_TECHNOLOGY.get(term.toLowerCase(Locale.ROOT));
            if (technology != null) {
                weights.merge(technology, 1, Integer::sum);
            }
        }
        return weights;
    }

    private static Set<String> tokens(List<String> terms, List<String> skills) {
        Set<String> out = new HashSet<>();
        terms.forEach(t -> out.addAll(tokenize(t)));
        skills.forEach(s -> out.addAll(tokenize(s)));
        out.removeAll(Set.of("and", "the", "with", "for", "api", "apis", "development", "design", "using", "tools"));
        return out;
    }

    private static Set<String> tokenize(String text) {
        Set<String> out = new HashSet<>();
        for (String token : text.toLowerCase(Locale.ROOT).split("[^a-z0-9#+.]+")) {
            if (token.length() >= 3) {
                out.add(token);
            }
        }
        return out;
    }

    static String seniority(int years) {
        if (years >= 8) {
            return "SENIOR";
        }
        return years >= 3 ? "MID" : "JUNIOR";
    }

    private static int difficultyFit(String difficulty, String seniority) {
        String d = difficulty == null ? "" : difficulty.toUpperCase(Locale.ROOT);
        return switch (seniority) {
            case "SENIOR" -> "HARD".equals(d) ? 2 : "MEDIUM".equals(d) ? 1 : 0;
            case "MID" -> "MEDIUM".equals(d) ? 2 : 1;
            default -> "EASY".equals(d) ? 2 : "MEDIUM".equals(d) ? 1 : 0;
        };
    }

    private static List<FollowUp> followUps(ResumeProfile profile, List<String> terms) {
        List<FollowUp> out = new ArrayList<>();
        for (Entry project : profile.projects().stream().limit(3).toList()) {
            String name = shorten(project.title());
            out.add(new FollowUp(name,
                    "Walk me through \"" + name + "\": what problem it solved, your part in it, and how you would know it was working in production.",
                    "Project"));
            out.add(new FollowUp(name,
                    "In \"" + name + "\", which design decision would you change if you started again, and why?", "Project"));
            if (!project.details().isEmpty()) {
                out.add(new FollowUp(name,
                        "You wrote: \"" + shorten(project.details().get(0)) + "\". How did you measure or verify that?", "Project"));
            }
        }
        for (Entry job : profile.experience().stream().limit(2).toList()) {
            String name = shorten(job.title());
            out.add(new FollowUp(name,
                    "At \"" + name + "\", describe the hardest technical problem you owned and how you solved it.", "Experience"));
        }
        for (String term : terms.stream().limit(4).toList()) {
            out.add(new FollowUp(term,
                    "You list " + term + ". Where have you used it in anger, and what went wrong the first time?", "Skill"));
        }
        return out;
    }

    private static String shorten(String text) {
        String single = text.replaceAll("\\s+", " ").strip();
        return single.length() <= 90 ? single : single.substring(0, 87) + "...";
    }
}
