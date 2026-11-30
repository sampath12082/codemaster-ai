package com.codemaster.progress;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProgressEventRepository extends JpaRepository<ProgressEventEntity, Long> {

    List<ProgressEventEntity> findByUserIdOrderByOccurredAtAsc(String userId);

    long countByUserIdAndQuestionIdAndEventType(String userId, String questionId, EventType eventType);
}
