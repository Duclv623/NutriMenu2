package com.menufood.userservice.dao.repository;

import com.menufood.userservice.entity.UserProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface UserProfileRepository extends JpaRepository<UserProfile, UUID> {
    @Query("select p.version from UserProfile p where p.userId = ?1")
    Optional<Long> findVersionByUserId(UUID userId);
}
