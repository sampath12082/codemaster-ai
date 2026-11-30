package com.codemaster.progress;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ProgressEventRepository extends JpaRepository<ProgressEventEntity, Long> {
}
