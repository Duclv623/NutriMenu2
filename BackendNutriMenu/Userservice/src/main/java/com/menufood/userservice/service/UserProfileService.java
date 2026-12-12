package com.menufood.userservice.service;

import com.menufood.userservice.dto.request.UserProfileRequestDTO;
import com.menufood.userservice.dto.response.UserProfileResponseDTO;

import java.util.Optional;
import java.util.UUID;

public interface UserProfileService {
    Optional<UserProfileResponseDTO> findProfile(UUID userId);

    UserProfileResponseDTO getProfile(String email);

    UserProfileResponseDTO saveProfile(String email, UserProfileRequestDTO request);
}
