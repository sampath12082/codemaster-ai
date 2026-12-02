package com.codemaster.resume;

import com.codemaster.resume.ResumeProfile.Entry;
import java.time.Year;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns resume text into a {@link ResumeProfile} with plain rules: section headings, bullet lines, and a list of
 * known technology names. No outside service is involved, so resume text never leaves this process.
 */
public final class ResumeStructurer {

    private enum Section { NONE, SKILLS, EXPERIENCE, PROJECTS, EDUCATION, OTHER }

    private static final Map<String, Section> HEADINGS = new LinkedHashMap<>();

    static {
        for (String h : List.of("skills", "technical skills", "key skills", "core skills", "core competencies",
                "technologies", "tech stack", "technical expertise", "technical proficiency", "skills summary")) {
            HEADINGS.put(h, Section.SKILLS);
        }
        for (String h : List.of("experience", "work experience", "professional experience", "employment",
                "employment history", "work history", "career history", "professional background")) {
            HEADINGS.put(h, Section.EXPERIENCE);
        }
        for (String h : List.of("projects", "personal projects", "academic projects", "key projects",
                "selected projects", "project experience", "notable projects")) {
            HEADINGS.put(h, Section.PROJECTS);
        }
        for (String h : List.of("education", "academic background", "qualifications", "academics",
                "education and training")) {
            HEADINGS.put(h, Section.EDUCATION);
        }
        for (String h : List.of("summary", "professional summary", "profile", "objective", "career objective",
                "certifications", "certificates", "awards", "achievements", "interests", "languages", "references",
                "publications", "contact", "declaration", "volunteering", "training")) {
            HEADINGS.put(h, Section.OTHER);
        }
    }

    /** Canonical name and the pattern that finds it. Boundaries are written out because \b fails on "c++" and ".net". */
    private static final Map<String, Pattern> TECHNOLOGIES = new LinkedHashMap<>();

    static {
        String[][] lexicon = {
                {"Java", "java"}, {"Spring Boot", "spring\\s*boot"}, {"Spring", "spring(?:\\s+(?:framework|mvc|security|data|cloud))?"},
                {"Hibernate", "hibernate"}, {"JPA", "jpa"}, {"Microservices", "micro-?services?"},
                {"Kafka", "kafka"}, {"RabbitMQ", "rabbit\\s*mq"}, {"REST", "rest(?:ful)?(?:\\s+apis?)?"},
                {"gRPC", "grpc"}, {"GraphQL", "graphql"}, {"Maven", "maven"}, {"Gradle", "gradle"},
                {"JUnit", "junit"}, {"Mockito", "mockito"}, {"Kotlin", "kotlin"}, {"Scala", "scala"},
                {"Python", "python"}, {"Django", "django"}, {"Flask", "flask"}, {"FastAPI", "fastapi"},
                {"JavaScript", "java\\s*script"}, {"TypeScript", "type\\s*script"}, {"React", "react(?:\\.?js)?"},
                {"Angular", "angular"}, {"Node.js", "node(?:\\.?js)?"}, {"C#", "c#"}, {".NET", "\\.net"}, {"Go", "golang"},
                {"SQL Server", "(?:ms\\s*)?sql\\s*server|t-?sql"}, {"SQL", "sql"}, {"MySQL", "mysql"},
                {"PostgreSQL", "postgres(?:ql)?"}, {"Oracle", "oracle"}, {"MongoDB", "mongo\\s*db"},
                {"Redis", "redis"}, {"DynamoDB", "dynamo\\s*db"}, {"Elasticsearch", "elastic\\s*search"},
                {"AWS", "aws|amazon\\s+web\\s+services"}, {"EC2", "ec2"}, {"S3", "s3"}, {"Lambda", "lambda"},
                {"SQS", "sqs"}, {"SNS", "sns"}, {"CloudFormation", "cloud\\s*formation"}, {"Terraform", "terraform"},
                {"Docker", "docker"}, {"Kubernetes", "kubernetes|k8s"}, {"Jenkins", "jenkins"},
                {"CI/CD", "ci\\s*/\\s*cd"}, {"Git", "git(?:hub|lab)?"}, {"Linux", "linux"},
                {"Distributed Systems", "distributed\\s+systems?"}, {"Event-Driven", "event-?\\s*driven"},
                {"OAuth", "oauth2?"}, {"JWT", "jwt"}, {"Spring Security", "spring\\s*security"},
                {"Multithreading", "multi-?\\s*threading|concurrency"}, {"Streams", "(?:java\\s+)?streams?\\s+api"},
                {"Agile", "agile|scrum"}, {"Team Leadership", "(?:team|tech(?:nical)?)\\s+lead(?:ership)?|engineering\\s+manage(?:r|ment)"},
        };
        for (String[] pair : lexicon) {
            TECHNOLOGIES.put(pair[0], Pattern.compile("(?<![A-Za-z0-9+#.])(?:" + pair[1] + ")(?![A-Za-z0-9+#])",
                    Pattern.CASE_INSENSITIVE));
        }
    }

    private static final Pattern BULLET = Pattern.compile("^[\\-*•●▪–·‣o]\\s+(.*)$");
    private static final Pattern YEARS = Pattern.compile("(\\d{1,2})\\s*\\+?\\s*(?:years?|yrs?)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern RANGE = Pattern.compile(
            "\\b((?:19|20)\\d{2})\\s*(?:-|–|—|to)\\s*((?:19|20)\\d{2}|present|current|now)\\b", Pattern.CASE_INSENSITIVE);

    private ResumeStructurer() {
    }

    public static ResumeProfile parse(String text) {
        List<String> skills = new ArrayList<>();
        Map<Section, List<Entry>> entries = new LinkedHashMap<>();
        Section current = Section.NONE;
        String openTitle = null;
        List<String> openDetails = new ArrayList<>();

        for (String raw : text.split("\n")) {
            String line = raw.strip();
            if (line.isEmpty()) {
                continue;
            }
            String[] heading = headingWithInlineContent(line);
            if (heading != null) {
                closeEntry(entries, current, openTitle, openDetails);
                openTitle = null;
                openDetails = new ArrayList<>();
                current = HEADINGS.get(heading[0]);
                if (current == Section.SKILLS && !heading[1].isEmpty()) {
                    skills.addAll(splitSkills(heading[1]));
                }
                continue;
            }
            Matcher bullet = BULLET.matcher(line);
            boolean isBullet = bullet.matches();
            String content = isBullet ? bullet.group(1).strip() : line;
            if (current == Section.SKILLS) {
                skills.addAll(splitSkills(stripLabel(content)));
            } else if (current == Section.EXPERIENCE || current == Section.PROJECTS || current == Section.EDUCATION) {
                boolean continuation = openTitle != null
                        && (isBullet || (openDetails.isEmpty() && looksLikeDateLine(content)));
                if (continuation) {
                    openDetails.add(content);
                } else {
                    closeEntry(entries, current, openTitle, openDetails);
                    openTitle = content;
                    openDetails = new ArrayList<>();
                }
            }
        }
        closeEntry(entries, current, openTitle, openDetails);

        List<Entry> experience = entries.getOrDefault(Section.EXPERIENCE, List.of());
        return new ResumeProfile(
                dedupe(skills),
                detectTechnologies(text),
                experience,
                entries.getOrDefault(Section.PROJECTS, List.of()),
                entries.getOrDefault(Section.EDUCATION, List.of()),
                yearsOfExperience(text, experience));
    }

    private static void closeEntry(Map<Section, List<Entry>> entries, Section section, String title, List<String> details) {
        if (title != null) {
            entries.computeIfAbsent(section, k -> new ArrayList<>()).add(new Entry(title, List.copyOf(details)));
        }
    }

    private static boolean looksLikeDateLine(String line) {
        return RANGE.matcher(line).find() && line.length() < 60;
    }

    /** Returns {heading, rest} when the line is a known heading, alone or followed by "Heading: content". */
    private static String[] headingWithInlineContent(String line) {
        String lower = line.toLowerCase(Locale.ROOT);
        String bare = lower.replaceAll("[:\\-–—\\s]+$", "").strip();
        if (HEADINGS.containsKey(bare)) {
            return new String[] {bare, ""};
        }
        int colon = lower.indexOf(':');
        if (colon > 0 && colon < 40) {
            String head = lower.substring(0, colon).strip();
            // "Languages: Java, Kotlin" under Skills is a label, not a new section, so only the four sections the
            // interview uses may carry their content on the heading line.
            if (HEADINGS.containsKey(head) && HEADINGS.get(head) != Section.OTHER) {
                return new String[] {head, line.substring(colon + 1).strip()};
            }
        }
        return null;
    }

    /** "Languages: Java, Kotlin" under a skills heading: the label is not a skill. */
    private static String stripLabel(String content) {
        int colon = content.indexOf(':');
        return colon > 0 && colon < 30 ? content.substring(colon + 1) : content;
    }

    private static List<String> splitSkills(String content) {
        List<String> out = new ArrayList<>();
        for (String part : content.split("[,;|•·/]| {3,}")) {
            String skill = part.strip().replaceAll("^[\\-*]+\\s*", "");
            if (!skill.isEmpty() && skill.length() <= 40) {
                out.add(skill);
            }
        }
        return out;
    }

    static List<String> detectTechnologies(String text) {
        Set<String> found = new LinkedHashSet<>();
        for (Map.Entry<String, Pattern> tech : TECHNOLOGIES.entrySet()) {
            if (tech.getValue().matcher(text).find()) {
                found.add(tech.getKey());
            }
        }
        // "Spring" is reported only when nothing more specific was found, and "SQL" only without a named database.
        if (found.contains("Spring Boot") || found.contains("Spring Security")) {
            found.remove("Spring");
        }
        if (found.contains("SQL Server") || found.contains("MySQL") || found.contains("PostgreSQL")) {
            found.remove("SQL");
        }
        return List.copyOf(found);
    }

    static int yearsOfExperience(String text, List<Entry> experience) {
        int stated = 0;
        Matcher years = YEARS.matcher(text);
        while (years.find()) {
            int value = Integer.parseInt(years.group(1));
            if (value <= 45) {
                stated = Math.max(stated, value);
            }
        }
        if (stated > 0) {
            return stated;
        }
        int now = Year.now().getValue();
        int earliest = Integer.MAX_VALUE;
        int latest = 0;
        StringBuilder joined = new StringBuilder();
        for (Entry entry : experience) {
            joined.append(entry.title()).append('\n');
            entry.details().forEach(d -> joined.append(d).append('\n'));
        }
        Matcher range = RANGE.matcher(joined);
        while (range.find()) {
            int start = Integer.parseInt(range.group(1));
            String endText = range.group(2).toLowerCase(Locale.ROOT);
            int end = Character.isDigit(endText.charAt(0)) ? Integer.parseInt(endText) : now;
            earliest = Math.min(earliest, start);
            latest = Math.max(latest, end);
        }
        return earliest == Integer.MAX_VALUE ? 0 : Math.max(0, Math.min(latest - earliest, 45));
    }

    private static List<String> dedupe(List<String> values) {
        return List.copyOf(new LinkedHashSet<>(values));
    }
}
