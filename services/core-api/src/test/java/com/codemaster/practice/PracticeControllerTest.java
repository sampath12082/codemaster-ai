package com.codemaster.practice;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codemaster.quiz.QuizService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class PracticeControllerTest {

    private final AttemptService attempts = mock(AttemptService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(
            new PracticeController(attempts, mock(QuizService.class))).build();

    @Test
    void startReturnsCreated() throws Exception {
        mvc.perform(post("/api/v1/questions/java-004-two-sum/attempts").principal(() -> "alice"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.questionId").value("java-004-two-sum"));
    }

    @Test
    void submissionReturnsCountsAndCompileMessages() throws Exception {
        when(attempts.submit(anyString(), anyString(), anyString()))
                .thenReturn(new AttemptService.SubmissionResult("COMPLETED", false, 2, 1, List.of(), List.of(), List.of(), List.of(), null));

        mvc.perform(post("/api/v1/questions/java-004-two-sum/submissions")
                        .principal(() -> "alice")
                        .contentType("application/json")
                        .content("{\"code\":\"class Solution {}\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passedAll").value(false))
                .andExpect(jsonPath("$.failed").value(1));
    }

    @Test
    void unavailableGraderIsServiceUnavailable() throws Exception {
        doThrow(new AttemptService.GraderUnavailableException("docker"))
                .when(attempts).submit(anyString(), anyString(), any());

        mvc.perform(post("/api/v1/questions/java-004-two-sum/submissions")
                        .principal(() -> "alice")
                        .contentType("application/json")
                        .content("{\"code\":\"class Solution {}\"}"))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void unknownQuestionIsNotFound() throws Exception {
        doThrow(new AttemptService.QuestionNotFoundException("nope"))
                .when(attempts).start(anyString(), anyString());

        mvc.perform(post("/api/v1/questions/nope/attempts").principal(() -> "alice"))
                .andExpect(status().isNotFound());
    }
}
