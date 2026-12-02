package com.codemaster.resume;

import java.util.List;

/**
 * What was read from a resume, in the four sections the interview uses. {@code technologies} are the well-known
 * stack names found anywhere in the text (canonical spelling); {@code skills} are the items listed under the skills
 * heading, as written.
 */
public record ResumeProfile(
        List<String> skills,
        List<String> technologies,
        List<Entry> experience,
        List<Entry> projects,
        List<Entry> education,
        int yearsOfExperience) {

    /** One job, project or degree: its heading line and the bullet points under it. */
    public record Entry(String title, List<String> details) {
    }

    public boolean isEmpty() {
        return skills.isEmpty() && technologies.isEmpty() && experience.isEmpty() && projects.isEmpty()
                && education.isEmpty();
    }
}
