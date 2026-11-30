package com.codemaster.progress;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** Maps the append-only progress_event table. Rows are inserted, never updated or deleted. */
@Entity
@Table(name = "progress_event")
public class ProgressEventEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, length = 64)
    private String userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 30)
    private EventType eventType;

    @Column(name = "question_id", length = 100)
    private String questionId;

    @Column(name = "skill_id", length = 100)
    private String skillId;

    @Column(name = "technology_version_id")
    private Long technologyVersionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "difficulty", length = 10)
    private Difficulty difficulty;

    @Column(name = "metric_value")
    private Long metricValue;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected ProgressEventEntity() {
        // required by JPA
    }

    static ProgressEventEntity from(ProgressEvent event) {
        ProgressEventEntity entity = new ProgressEventEntity();
        entity.userId = event.userId();
        entity.eventType = event.type();
        entity.questionId = event.questionId();
        entity.skillId = event.skillId();
        entity.technologyVersionId = event.technologyVersionId();
        entity.difficulty = event.difficulty();
        entity.metricValue = event.value();
        entity.occurredAt = event.occurredAt();
        return entity;
    }

    ProgressEvent toEvent() {
        return new ProgressEvent(userId, eventType, questionId, skillId,
                technologyVersionId, difficulty, metricValue, occurredAt);
    }

    public Long getId() {
        return id;
    }

    public String getUserId() {
        return userId;
    }

    public EventType getEventType() {
        return eventType;
    }

    public String getSkillId() {
        return skillId;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
